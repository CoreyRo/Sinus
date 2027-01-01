// Run against the staged UI source with clang -std=c11 -I<staged-ui> windows-font-raster.c
// -o windows-font-raster.exe -ldwrite -lole32 -luuid -lgdi32 -luser32.
// Arguments: absolute bundled fonts/google directory, optional verified Roboto fixture directory.
#include "win/text_win.c"
#include <assert.h>
#ifdef NDEBUG
#error This regression requires assertions.
#endif

typedef struct {
    unsigned width, height;
    uint64_t ink, hash;
} Mask;

static Mask mask(UiText *text, IDWriteFontFace *face, uint16_t glyph, float pixels) {
    const GlyphEntry *entry = raster_glyph(text, face, intern_face(text, face, NULL),
        quantize_em_q4(pixels), glyph, 0, false);
    assert(entry && entry->w && entry->h);
    const uint8_t *atlas = ui_text_atlas(text);
    Mask m = {entry->w, entry->h, 0, 14695981039346656037ull};
    for (unsigned y = 0; y < entry->h; ++y) {
        const uint8_t *row = atlas + (size_t)(entry->y + y) * UI_ATLAS_DIM + entry->x;
        for (unsigned x = 0; x < entry->w; ++x) {
            m.ink += row[x];
            m.hash = (m.hash ^ row[x]) * 1099511628211ull;
        }
    }
    assert(m.ink > 0);
    return m;
}

static uint16_t glyph_for(IDWriteFontFace *face, UINT32 scalar) {
    UINT16 glyph = 0;
    assert(SUCCEEDED(face->lpVtbl->GetGlyphIndices(face, &scalar, 1, &glyph)));
    return glyph;
}

static bool same_mask(Mask a, Mask b) {
    return a.width == b.width && a.height == b.height && a.ink == b.ink && a.hash == b.hash;
}

static void register_file(UiText *text, unsigned slot, const char *dir, const char *file) {
    char path[2048];
    int length = snprintf(path, sizeof(path), "%s/%s", dir, file);
    assert(length > 0 && length < sizeof(path));
    assert(ui_text_register_face(text, slot, (const uint8_t *)path, length, 0));
}

static Mask sample(UiText *text, IDWriteFontFace *face, float pixels) {
    return mask(text, face, glyph_for(face, 'A'), pixels);
}

int main(int argc, char **argv) {
    assert(argc == 2 || argc == 3);
    UiText *text = ui_text_create(1);
    assert(text);
    register_file(text, 18, argv[1], "FiraMono/Regular.ttf");
    register_file(text, 23, argv[1], "FiraCode/Regular.ttf");
    register_file(text, 24, argv[1], "Kripa/Regular.ttf");
    register_file(text, 25, argv[1], "Montserrat/Regular.ttf");
    register_file(text, 30, argv[1], "Montserrat/SemiBold.ttf");
    register_file(text, 31, argv[1], "Montserrat/Bold.ttf");
    if (argc == 3) {
        const char *styles[] = {"Roboto-Regular.ttf", "Roboto-Bold.ttf", "Roboto-Italic.ttf", "Roboto-BoldItalic.ttf"};
        for (unsigned i = 0; i < 4; ++i) register_file(text, 26+i, argv[2], styles[i]);
    }
    const uint8_t mixed[] = u8"!=\uE0A0\uE0A1\uE0A2\uE0B0\uE0B1\uE0B2\uE0B3=>";
    const UINT32 scalars[] = {'!', '=', 0xe0a0, 0xe0a1, 0xe0a2, 0xe0b0, 0xe0b1, 0xe0b2, 0xe0b3, '=', '>'};
    const float scales[] = {1.0f, 1.25f, 1.5f, 2.0f};
    uint64_t previous_ink = 0;
    for (unsigned k = 0; k < 4; ++k) {
        float scale = scales[k], pixels = 16.0f * scale;
        ui_text_set_scale(text, scale);
        ui_text_begin_frame(text);
        const ShapedGlyph *glyphs;
        float width;
        assert(shape_cached(text, 18, mixed, sizeof(mixed)-1, pixels, &glyphs, &width) == 11);
        uint64_t donor_ink = 0;
        for (unsigned i = 0; i < 11; ++i) {
            bool donor = i >= 2 && i < 9;
            IDWriteFontFace *expected = text->slots[donor ? 23 : 18].face;
            if (donor) assert(!glyph_for(text->slots[18].face, scalars[i]));
            Mask expected_mask = mask(text, expected, glyph_for(expected, scalars[i]), pixels);
            Mask actual = mask(text, glyphs[i].face, glyphs[i].gid, pixels);
            assert(same_mask(actual, expected_mask));
            if (donor) donor_ink += actual.ink;
        }
        assert(donor_ink > previous_ink);
        previous_ink = donor_ink;
        // Fira Code contextually substitutes component glyphs without necessarily reducing their count.
        const uint8_t op[] = "!=";
        assert(shape_cached(text, 23, op, 2, pixels, &glyphs, &width) == 2);
        bool changed = false;
        for (unsigned i = 0; i < 2; ++i) {
            if (glyphs[i].gid != glyph_for(text->slots[23].face, op[i])) changed = true;
        }
        assert(changed);
        // Compare the actual contextual glyph coverage to the two isolated Fira Code glyph masks.
        bool operator_ink_changed = false;
        for (unsigned i = 0; i < 2; ++i) {
            const GlyphEntry *drawn = raster_glyph(text, glyphs[i].face, glyphs[i].face_id,
                glyphs[i].em_q4, glyphs[i].gid, 0, false);
            Mask isolated = mask(text, text->slots[23].face, glyph_for(text->slots[23].face, op[i]), pixels);
            assert(drawn);
            if (!drawn->w || !drawn->h ||
                !same_mask(mask(text, glyphs[i].face, glyphs[i].gid, pixels), isolated)) {
                operator_ink_changed = true;
            }
        }
        assert(operator_ink_changed);
        const uint8_t arabic[] = u8"\u0634";
        assert(!glyph_for(text->slots[18].face, 0x0634));
        assert(shape_cached(text, 18, arabic, sizeof(arabic)-1, pixels, &glyphs, &width) == 1);
        assert(glyphs[0].face != text->slots[23].face && glyphs[0].gid);
        assert(mask(text, glyphs[0].face, glyphs[0].gid, pixels).ink > 0);
        Mask regular = sample(text, text->slots[24].face, pixels);
        Mask other = sample(text, text->slots[25].face, pixels);
        assert(!same_mask(regular, other));
        Mask semibold = sample(text, text->slots[30].face, pixels);
        Mask bold = sample(text, text->slots[31].face, pixels);
        assert(other.ink < semibold.ink && semibold.ink < bold.ink);
        IDWriteFontFace *thin = create_variable_axis_face(text->slots[24].face, DWRITE_FONT_AXIS_TAG_WEIGHT, 100, 0.5f);
        IDWriteFontFace *heavy = create_variable_axis_face(text->slots[24].face, DWRITE_FONT_AXIS_TAG_WEIGHT, 900, 0.5f);
        assert(thin && heavy);
        Mask light_mask = sample(text, thin, pixels), heavy_mask = sample(text, heavy, pixels);
        assert(light_mask.ink < regular.ink && regular.ink < heavy_mask.ink);
        DW_RELEASE(thin);
        DW_RELEASE(heavy);
        printf("%.2fx Powerline ink %llu; Kripa wght 100/400/900 ink %llu/%llu/%llu; Montserrat 400/600/700 ink %llu/%llu/%llu",
            scale, donor_ink, light_mask.ink, regular.ink, heavy_mask.ink, other.ink, semibold.ink, bold.ink);
        if (argc == 3) {
            Mask styles[4];
            for (unsigned i = 0; i < 4; ++i) {
                styles[i] = sample(text, text->slots[26+i].face, pixels);
                for (unsigned j = 0; j < i; ++j) assert(!same_mask(styles[i], styles[j]));
            }
            assert(styles[1].ink > styles[0].ink && styles[3].ink > styles[2].ink);
            printf("; Roboto regular/bold/italic/bold-italic ink %llu/%llu/%llu/%llu",
                styles[0].ink, styles[1].ink, styles[2].ink, styles[3].ink);
        }
        puts("");
    }
    ui_text_destroy(text);
    return 0;
}
