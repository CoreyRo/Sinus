/* Native AT-SPI transport. ATK's bridge owns registration, object lifetime on
 * D-Bus, the Accessible/Action interfaces, state and Cache event encoding. */
#include "ui_host_abi.h"
#include <atk/atk.h>
#include <atk-bridge.h>
#include <string.h>

typedef bool (*Press)(void *, uint64_t);
typedef struct Bridge Bridge;
typedef struct SinusAtspiNode SinusAtspiNode;
struct SinusAtspiNode {
    AtkObject object;
    Bridge *owner;
    UiA11yNode wire;
    GPtrArray *children; /* borrowed; the window's id table owns each node */
    gboolean live;
};
typedef AtkObjectClass SinusAtspiNodeClass;
G_DEFINE_TYPE(SinusAtspiNode, node, ATK_TYPE_OBJECT)
typedef struct {
    SinusAtspiNode base;
} SinusAtspiActionNode;
typedef SinusAtspiNodeClass SinusAtspiActionNodeClass;
static void action_iface(AtkActionIface *iface);
G_DEFINE_TYPE_WITH_CODE(SinusAtspiActionNode, action_node, node_get_type(),
                        G_IMPLEMENT_INTERFACE(ATK_TYPE_ACTION, action_iface))

struct Bridge {
    GHashTable *nodes;
    SinusAtspiNode *window;
    uint64_t focus;
    Press press;
    void *ctx;
};
static SinusAtspiNode *application;
static guint windows;

static gint n_children(AtkObject *obj) {
    return (gint)((SinusAtspiNode *)obj)->children->len;
}
static AtkObject *ref_child(AtkObject *obj, gint index) {
    GPtrArray *list = ((SinusAtspiNode *)obj)->children;
    if (index < 0 || (guint)index >= list->len)
        return NULL;
    return g_object_ref(g_ptr_array_index(list, index));
}
static gint index_in_parent(AtkObject *obj) {
    SinusAtspiNode *parent = (SinusAtspiNode *)atk_object_get_parent(obj);
    guint pos;
    return parent && g_ptr_array_find(parent->children, obj, &pos) ? (gint)pos : -1;
}
static gboolean disabled(SinusAtspiNode *n) {
    for (; n; n = (SinusAtspiNode *)atk_object_get_parent(ATK_OBJECT(n))) {
        if (!n->live || (n->wire.flags & UI_A11Y_FLAG_DISABLED))
            return TRUE;
    }
    return FALSE;
}
static AtkStateSet *ref_state(AtkObject *obj) {
    SinusAtspiNode *n = (SinusAtspiNode *)obj;
    AtkStateSet *set = atk_state_set_new();
    if (!n->live) {
        atk_state_set_add_state(set, ATK_STATE_DEFUNCT);
        return set;
    }
    atk_state_set_add_state(set, ATK_STATE_VISIBLE);
    atk_state_set_add_state(set, ATK_STATE_SHOWING);
    if (!disabled(n)) {
        atk_state_set_add_state(set, ATK_STATE_ENABLED);
        atk_state_set_add_state(set, ATK_STATE_SENSITIVE);
    }
    if (ATK_IS_ACTION(obj) || n->wire.role == UI_A11Y_ROLE_TEXT_FIELD)
        atk_state_set_add_state(set, ATK_STATE_FOCUSABLE);
    if (n->owner && n->wire.id && n->owner->focus == n->wire.id)
        atk_state_set_add_state(set, ATK_STATE_FOCUSED);
    if (n->wire.role == UI_A11Y_ROLE_TEXT_FIELD && !(n->wire.flags & UI_A11Y_FLAG_READ_ONLY))
        atk_state_set_add_state(set, ATK_STATE_EDITABLE);
    if (n->wire.flags & UI_A11Y_FLAG_CHECKED)
        atk_state_set_add_state(set, ATK_STATE_CHECKED);
    if (n->wire.flags & UI_A11Y_FLAG_SELECTED)
        atk_state_set_add_state(set, ATK_STATE_SELECTED);
    if (n->wire.flags & UI_A11Y_FLAG_SELECTABLE)
        atk_state_set_add_state(set, ATK_STATE_SELECTABLE);
    if (n->wire.flags & UI_A11Y_FLAG_EXPANDED)
        atk_state_set_add_state(set, ATK_STATE_EXPANDED);
    return set;
}
static void finalize(GObject *obj) {
    g_ptr_array_unref(((SinusAtspiNode *)obj)->children);
    G_OBJECT_CLASS(node_parent_class)->finalize(obj);
}
static void node_class_init(SinusAtspiNodeClass *cls) {
    cls->get_n_children = n_children;
    cls->ref_child = ref_child;
    cls->get_index_in_parent = index_in_parent;
    cls->ref_state_set = ref_state;
    G_OBJECT_CLASS(cls)->finalize = finalize;
}
static void node_init(SinusAtspiNode *n) {
    n->children = g_ptr_array_new();
    n->live = TRUE;
}
static void action_node_class_init(SinusAtspiActionNodeClass *cls) {
    (void)cls;
}
static void action_node_init(SinusAtspiActionNode *n) {
    (void)n;
}
static gboolean do_action(AtkAction *action, gint index) {
    SinusAtspiNode *n = (SinusAtspiNode *)action;
    return index == 0 && n->owner && !disabled(n) && n->owner->press(n->owner->ctx, n->wire.id);
}
static gint action_count(AtkAction *action) {
    return disabled((SinusAtspiNode *)action) ? 0 : 1;
}
static const gchar *action_name(AtkAction *action, gint index) {
    (void)action;
    return index == 0 ? "click" : NULL;
}
static void action_iface(AtkActionIface *iface) {
    iface->do_action = do_action;
    iface->get_n_actions = action_count;
    iface->get_name = action_name;
    iface->get_localized_name = action_name;
}
static gboolean actionable(uint8_t role) {
    return role == UI_A11Y_ROLE_BUTTON || role == UI_A11Y_ROLE_SWITCH || role == UI_A11Y_ROLE_RADIO_BUTTON;
}
static AtkRole node_role(uint8_t role) {
    static const AtkRole roles[] = {
        ATK_ROLE_PANEL,   ATK_ROLE_TABLE,    ATK_ROLE_SCROLL_PANE,  ATK_ROLE_LIST,  ATK_ROLE_LIST_ITEM,
        ATK_ROLE_HEADING, ATK_ROLE_LABEL,    ATK_ROLE_PUSH_BUTTON,  ATK_ROLE_ENTRY, ATK_ROLE_CHECK_BOX,
        ATK_ROLE_DIALOG,  ATK_ROLE_EMBEDDED, ATK_ROLE_RADIO_BUTTON, ATK_ROLE_IMAGE};
    return role < G_N_ELEMENTS(roles) ? roles[role] : ATK_ROLE_PANEL;
}
static SinusAtspiNode *make_node(Bridge *b, AtkRole role, gboolean action) {
    SinusAtspiNode *n = g_object_new(action ? action_node_get_type() : node_get_type(), NULL);
    n->owner = b;
    atk_object_initialize(ATK_OBJECT(n), NULL);
    atk_object_set_role(ATK_OBJECT(n), role);
    return n;
}
static void detach(SinusAtspiNode *n) {
    AtkObject *obj = ATK_OBJECT(n);
    SinusAtspiNode *parent = (SinusAtspiNode *)atk_object_get_parent(obj);
    if (!parent)
        return;
    gint i = index_in_parent(obj);
    if (i >= 0) {
        g_ptr_array_remove_index(parent->children, (guint)i);
        g_signal_emit_by_name(parent, "children-changed::remove", (guint)i, obj);
    }
    atk_object_set_parent(obj, NULL);
}
static void attach(SinusAtspiNode *parent, SinusAtspiNode *n) {
    if (atk_object_get_parent(ATK_OBJECT(n)) == ATK_OBJECT(parent))
        return;
    detach(n);
    atk_object_set_parent(ATK_OBJECT(n), ATK_OBJECT(parent));
    g_ptr_array_add(parent->children, n);
    g_signal_emit_by_name(parent, "children-changed::add", parent->children->len - 1, ATK_OBJECT(n));
}
static AtkObject *root(void) {
    return ATK_OBJECT(application);
}
static const gchar *toolkit(void) {
    return "Blood";
}
static const gchar *version(void) {
    return "0.0.30";
}

Bridge *sinus_atspi_open(const char *title, Press press, void *ctx) {
    if (!g_getenv("DBUS_SESSION_BUS_ADDRESS") && !g_getenv("AT_SPI_BUS_ADDRESS"))
        return NULL;
    if (!application) {
        AtkUtilClass *util = g_type_class_ref(ATK_TYPE_UTIL);
        application = make_node(NULL, ATK_ROLE_APPLICATION, FALSE);
        atk_object_set_name(root(), title && *title ? title : "Blood");
        util->get_root = root;
        util->get_toolkit_name = toolkit;
        util->get_toolkit_version = version;
    }
    if (!windows && atk_bridge_adaptor_init(NULL, NULL) != 0)
        return NULL;
    Bridge *b = g_new0(Bridge, 1);
    b->press = press;
    b->ctx = ctx;
    b->nodes = g_hash_table_new_full(g_int64_hash, g_int64_equal, NULL, g_object_unref);
    b->window = make_node(b, ATK_ROLE_FRAME, FALSE);
    atk_object_set_name(ATK_OBJECT(b->window), title && *title ? title : "Window");
    attach(application, b->window);
    windows++;
    return b;
}
static void remove_node(Bridge *b, uint64_t id) {
    SinusAtspiNode *n = g_hash_table_lookup(b->nodes, &id);
    if (!n)
        return;
    while (n->children->len)
        detach(g_ptr_array_index(n->children, n->children->len - 1));
    detach(n);
    n->live = FALSE;
    n->owner = NULL;
    atk_object_notify_state_change(ATK_OBJECT(n), ATK_STATE_DEFUNCT, TRUE);
    g_hash_table_remove(b->nodes, &id);
}
static gchar *slice(const uint8_t *bytes, uint64_t length, uint32_t at, uint32_t count) {
    if (!bytes || !count || at > length || count > length - at)
        return g_strdup("");
    return g_utf8_make_valid((const gchar *)bytes + at, count);
}
static void state_change(SinusAtspiNode *n, uint8_t previous, uint8_t flag, AtkStateType state) {
    if ((previous ^ n->wire.flags) & flag)
        atk_object_notify_state_change(ATK_OBJECT(n), state, !!(n->wire.flags & flag));
}
bool sinus_atspi_update(Bridge *b, const UiA11yNode *nodes, uint64_t count, const uint64_t *removed,
                        uint64_t removals, const uint8_t *bytes, uint64_t length, uint64_t focus,
                        bool focus_changed) {
    if (!b || (!nodes && count) || (!removed && removals))
        return false;
    for (uint64_t i = 0; i < removals; i++)
        remove_node(b, removed[i]);
    for (uint64_t i = 0; i < count; i++) {
        const UiA11yNode *w = &nodes[i];
        SinusAtspiNode *n = g_hash_table_lookup(b->nodes, &w->id);
        /* The ATK bridge acknowledges DoAction before calling the implementer.
         * Do not export the Action interface at all for a disabled control. */
        gboolean can_press = actionable(w->role) && !(w->flags & UI_A11Y_FLAG_DISABLED);
        GPtrArray *previous_children = NULL;
        if (n && ATK_IS_ACTION(n) != can_press) {
            previous_children = g_ptr_array_copy(n->children, NULL, NULL);
            remove_node(b, w->id);
            n = NULL;
        }
        if (!n) {
            n = make_node(b, node_role(w->role), can_press);
            n->wire.id = w->id;
            g_hash_table_insert(b->nodes, &n->wire.id, n);
        }
        if (previous_children) {
            for (guint j = 0; j < previous_children->len; j++)
                attach(n, g_ptr_array_index(previous_children, j));
            g_ptr_array_unref(previous_children);
        }
        uint8_t old_flags = n->wire.flags;
        n->wire = *w;
        if (atk_object_get_role(ATK_OBJECT(n)) != node_role(w->role))
            atk_object_set_role(ATK_OBJECT(n), node_role(w->role));
        gchar *name = slice(bytes, length, w->label_at, w->label_len);
        gchar *value = slice(bytes, length, w->value_at, w->value_len);
        if (g_strcmp0(atk_object_get_name(ATK_OBJECT(n)), name))
            atk_object_set_name(ATK_OBJECT(n), name);
        if (g_strcmp0(atk_object_get_description(ATK_OBJECT(n)), value))
            atk_object_set_description(ATK_OBJECT(n), value);
        g_free(name);
        g_free(value);
        if ((old_flags ^ w->flags) & UI_A11Y_FLAG_DISABLED) {
            atk_object_notify_state_change(ATK_OBJECT(n), ATK_STATE_ENABLED, !disabled(n));
            atk_object_notify_state_change(ATK_OBJECT(n), ATK_STATE_SENSITIVE, !disabled(n));
        }
        state_change(n, old_flags, UI_A11Y_FLAG_CHECKED, ATK_STATE_CHECKED);
        state_change(n, old_flags, UI_A11Y_FLAG_SELECTED, ATK_STATE_SELECTED);
        state_change(n, old_flags, UI_A11Y_FLAG_EXPANDED, ATK_STATE_EXPANDED);
    }
    /* A diff can introduce a child before its parent. Link only when every id exists. */
    for (uint64_t i = 0; i < count; i++) {
        const UiA11yNode *w = &nodes[i];
        SinusAtspiNode *n = g_hash_table_lookup(b->nodes, &w->id);
        SinusAtspiNode *parent = g_hash_table_lookup(b->nodes, &w->parent);
        attach(parent && parent != n ? parent : b->window, n);
    }
    if (focus_changed && b->focus != focus) {
        SinusAtspiNode *before = g_hash_table_lookup(b->nodes, &b->focus);
        SinusAtspiNode *after = g_hash_table_lookup(b->nodes, &focus);
        b->focus = focus;
        if (before)
            atk_object_notify_state_change(ATK_OBJECT(before), ATK_STATE_FOCUSED, FALSE);
        if (after)
            atk_object_notify_state_change(ATK_OBJECT(after), ATK_STATE_FOCUSED, TRUE);
    }
    return true;
}
bool sinus_atspi_announce(Bridge *b, const uint8_t *text, uint64_t len, bool polite) {
    if (!b || !text || !len)
        return false;
    gchar *message = slice(text, len, 0, (uint32_t)MIN(len, 4096));
    guint signal = g_signal_lookup("announcement", ATK_TYPE_OBJECT);
    if (signal)
        g_signal_emit_by_name(b->window, "announcement", message, polite ? 1 : 2);
    g_free(message);
    return signal != 0;
}
void sinus_atspi_pump(void) {
    for (guint i = 0; windows && i < 64 && g_main_context_iteration(NULL, FALSE); i++) {
    }
}
void sinus_atspi_close(Bridge *b) {
    if (!b)
        return;
    GHashTableIter iter;
    gpointer key;
    while (g_hash_table_size(b->nodes)) {
        g_hash_table_iter_init(&iter, b->nodes);
        if (g_hash_table_iter_next(&iter, &key, NULL))
            remove_node(b, *(uint64_t *)key);
    }
    g_hash_table_unref(b->nodes);
    detach(b->window);
    b->window->live = FALSE;
    b->window->owner = NULL;
    g_object_unref(b->window);
    g_free(b);
    if (--windows == 0)
        atk_bridge_adaptor_cleanup();
}
