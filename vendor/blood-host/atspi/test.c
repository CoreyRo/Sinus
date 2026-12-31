/* Run under a private D-Bus/AT-SPI session with test.sh. */
#include "ui_host_abi.h"
#include <atk/atk.h>
#include <assert.h>
#include <string.h>
typedef struct Bridge Bridge;
Bridge *sinus_atspi_open(const char *, bool (*)(void *, uint64_t), void *);
bool sinus_atspi_update(Bridge *, const UiA11yNode *, uint64_t, const uint64_t *, uint64_t, const uint8_t *,
                        uint64_t, uint64_t, bool);
void sinus_atspi_close(Bridge *);
static bool press(void *count, uint64_t id) {
    assert(id == 51);
    ++*(unsigned *)count;
    return true;
}
int main(void) {
    unsigned count = 0;
    Bridge *b = sinus_atspi_open("Serum accessibility test", press, &count);
    assert(b);
    const uint8_t text[] = "Send";
    UiA11yNode node = {
        .id = 51, .role = UI_A11Y_ROLE_BUTTON, .label_len = 4, .flags = UI_A11Y_FLAG_DISABLED};
    assert(sinus_atspi_update(b, &node, 1, NULL, 0, text, 4, 0, false));
    AtkObject *root = atk_get_root();
    AtkObject *window = atk_object_ref_accessible_child(root, 0);
    AtkObject *off = atk_object_ref_accessible_child(window, 0);
    assert(atk_object_get_role(off) == ATK_ROLE_PUSH_BUTTON && !strcmp(atk_object_get_name(off), "Send"));
    assert(!ATK_IS_ACTION(off));
    node.flags = 0;
    assert(sinus_atspi_update(b, &node, 1, NULL, 0, text, 4, 51, true));
    AtkObject *on = atk_object_ref_accessible_child(window, 0);
    assert(ATK_IS_ACTION(on) && atk_action_do_action(ATK_ACTION(on), 0) && count == 1);
    node.flags = UI_A11Y_FLAG_DISABLED;
    assert(sinus_atspi_update(b, &node, 1, NULL, 0, text, 4, 0, true));
    assert(!atk_action_do_action(ATK_ACTION(on), 0) && count == 1);
    AtkStateSet *states = atk_object_ref_state_set(on);
    assert(atk_state_set_contains_state(states, ATK_STATE_DEFUNCT));
    g_object_unref(states);
    g_object_unref(off);
    g_object_unref(on);
    g_object_unref(window);
    sinus_atspi_close(b);
    return 0;
}
