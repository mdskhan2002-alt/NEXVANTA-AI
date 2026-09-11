-- Relational SQLite Schema for WhatsApp Chatbot + Admin Management System
-- Compatible with SQLite, PostgreSQL, MySQL via standard ANSI SQL

PRAGMA foreign_keys = ON;

-- 1. ROLES
CREATE TABLE IF NOT EXISTS roles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    is_system INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 2. PERMISSIONS
CREATE TABLE IF NOT EXISTS permissions (
    id TEXT PRIMARY KEY,
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 3. ROLE_PERMISSIONS
CREATE TABLE IF NOT EXISTS role_permissions (
    role_id TEXT NOT NULL,
    permission_id TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (role_id, permission_id),
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
);

-- 4. ADMINS
CREATE TABLE IF NOT EXISTS admins (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active', -- 'active', 'inactive'
    last_login_at DATETIME,
    last_login_ip TEXT,
    force_password_change INTEGER DEFAULT 0,
    reset_token TEXT,
    reset_token_expires DATETIME,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME,
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT
);

-- 5. ADMIN_ROLES (for multi-role support)
CREATE TABLE IF NOT EXISTS admin_roles (
    admin_id TEXT NOT NULL,
    role_id TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (admin_id, role_id),
    FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE CASCADE,
    FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE
);

-- 6. BOT_SETTINGS
CREATE TABLE IF NOT EXISTS bot_settings (
    id TEXT PRIMARY KEY,
    setting_key TEXT NOT NULL UNIQUE,
    setting_value TEXT NOT NULL,
    setting_type TEXT DEFAULT 'string', -- 'string', 'json', 'boolean', 'number'
    description TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 7. BOT_MENUS
CREATE TABLE IF NOT EXISTS bot_menus (
    id TEXT PRIMARY KEY,
    menu_key TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    title_hi TEXT,
    title_hinglish TEXT,
    description TEXT,
    header_text TEXT,
    footer_text TEXT,
    is_active INTEGER DEFAULT 1,
    order_index INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 8. BOT_MENU_ITEMS
CREATE TABLE IF NOT EXISTS bot_menu_items (
    id TEXT PRIMARY KEY,
    menu_id TEXT NOT NULL,
    parent_item_id TEXT,
    label TEXT NOT NULL,
    label_hi TEXT,
    label_hinglish TEXT,
    action_type TEXT NOT NULL, -- 'reply', 'submenu', 'url', 'human_agent', 'booking', 'services', 'quote', 'support'
    action_payload TEXT,
    order_index INTEGER DEFAULT 0,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (menu_id) REFERENCES bot_menus(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_item_id) REFERENCES bot_menu_items(id) ON DELETE CASCADE
);

-- 9. BOT_REPLIES (Dynamic Auto Replies)
CREATE TABLE IF NOT EXISTS bot_replies (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    trigger_type TEXT NOT NULL, -- 'keyword', 'button', 'menu_item', 'fallback'
    trigger_match TEXT NOT NULL DEFAULT 'contains', -- 'exact', 'contains', 'regex'
    trigger_value TEXT NOT NULL,
    response_type TEXT NOT NULL DEFAULT 'text', -- 'text', 'image', 'video', 'document', 'audio', 'button', 'list', 'link', 'location'
    response_content TEXT NOT NULL,
    response_content_hi TEXT,
    response_content_hinglish TEXT,
    media_url TEXT,
    buttons_json TEXT, -- JSON array of buttons
    links_json TEXT,
    location_json TEXT,
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 10. CONVERSATION_FLOWS (Slot filling and multi-step state machine)
CREATE TABLE IF NOT EXISTS conversation_flows (
    id TEXT PRIMARY KEY,
    phone TEXT NOT NULL UNIQUE,
    flow_type TEXT NOT NULL, -- 'software', 'sms', 'quote', 'support', 'booking'
    current_step TEXT NOT NULL,
    state_data TEXT, -- JSON blob
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 11. CUSTOMERS
CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    phone TEXT NOT NULL UNIQUE,
    name TEXT,
    email TEXT,
    language TEXT DEFAULT 'en', -- 'en', 'hi', 'hinglish'
    status TEXT DEFAULT 'active', -- 'active', 'blocked'
    tags TEXT, -- comma-separated or JSON
    notes TEXT,
    first_interaction_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    last_interaction_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    total_messages INTEGER DEFAULT 0,
    total_bookings INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
);

-- 12. AGENTS
CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY,
    admin_id TEXT,
    name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone TEXT,
    is_online INTEGER DEFAULT 1,
    max_active_chats INTEGER DEFAULT 10,
    active_chats_count INTEGER DEFAULT 0,
    working_hours TEXT,
    skills TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (admin_id) REFERENCES admins(id) ON DELETE SET NULL
);

-- 13. CONVERSATIONS
CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    phone TEXT NOT NULL UNIQUE,
    customer_id TEXT,
    assigned_agent_id TEXT,
    status TEXT DEFAULT 'open', -- 'open', 'pending', 'assigned', 'closed'
    human_agent_takeover INTEGER DEFAULT 0,
    unread_count INTEGER DEFAULT 0,
    last_message TEXT,
    last_message_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    tags TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_agent_id) REFERENCES agents(id) ON DELETE SET NULL
);

-- 14. MESSAGES
CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    conversation_id TEXT,
    conversation_phone TEXT NOT NULL,
    direction TEXT NOT NULL, -- 'inbound', 'outbound'
    sender_type TEXT NOT NULL, -- 'customer', 'bot', 'agent', 'system'
    text TEXT,
    message_type TEXT DEFAULT 'text', -- 'text', 'interactive', 'image', 'video', 'document', 'audio', 'location'
    media_url TEXT,
    media_type TEXT,
    raw_payload TEXT,
    delivery_status TEXT DEFAULT 'delivered', -- 'sent', 'delivered', 'read', 'failed'
    meta_message_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
);

-- 15. SERVICES
CREATE TABLE IF NOT EXISTS services (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL DEFAULT 'software', -- 'software', 'sms', 'consulting'
    name TEXT NOT NULL,
    name_hi TEXT,
    name_hinglish TEXT,
    short_desc TEXT,
    price TEXT,
    duration TEXT,
    image_url TEXT,
    features TEXT, -- JSON array
    is_active INTEGER DEFAULT 1,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
);

-- 16. BOOKINGS
CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    booking_number TEXT NOT NULL UNIQUE,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    service_id TEXT,
    service_name TEXT NOT NULL,
    booking_date TEXT NOT NULL,
    booking_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending', -- 'Pending', 'Confirmed', 'Rejected', 'Rescheduled', 'Cancelled', 'Completed'
    assigned_agent_id TEXT,
    notes TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
    FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_agent_id) REFERENCES agents(id) ON DELETE SET NULL
);

-- 17. MEDIA
CREATE TABLE IF NOT EXISTS media (
    id TEXT PRIMARY KEY,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    file_path TEXT NOT NULL,
    url TEXT NOT NULL,
    category TEXT DEFAULT 'general', -- 'image', 'video', 'document', 'audio'
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    deleted_at DATETIME
);

-- 18. BROADCASTS
CREATE TABLE IF NOT EXISTS broadcasts (
    id TEXT PRIMARY KEY,
    campaign_name TEXT NOT NULL,
    message_text TEXT NOT NULL,
    media_url TEXT,
    target_audience TEXT DEFAULT 'all', -- 'all', 'active', 'tagged', 'custom'
    schedule_time DATETIME,
    status TEXT DEFAULT 'draft', -- 'draft', 'scheduled', 'running', 'paused', 'completed', 'cancelled'
    total_recipients INTEGER DEFAULT 0,
    sent_count INTEGER DEFAULT 0,
    delivered_count INTEGER DEFAULT 0,
    read_count INTEGER DEFAULT 0,
    failed_count INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 19. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY,
    user_id TEXT, -- NULL for broadcast to all admins/agents
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    type TEXT NOT NULL, -- 'booking', 'enquiry', 'customer', 'conversation', 'agent_assignment', 'system'
    link TEXT,
    is_read INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 20. REVIEWS
CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    service_id TEXT,
    service_name TEXT,
    rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
    comment TEXT,
    reply TEXT,
    status TEXT DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
    is_featured INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL,
    FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
);

-- 21. AUDIT_LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    admin_id TEXT,
    admin_name TEXT NOT NULL,
    action TEXT NOT NULL,
    resource TEXT NOT NULL,
    resource_id TEXT,
    old_value TEXT,
    new_value TEXT,
    ip_address TEXT,
    user_agent TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 22. SYSTEM_SETTINGS
CREATE TABLE IF NOT EXISTS system_settings (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL, -- 'general', 'business', 'whatsapp', 'bot', 'security', 'notification'
    setting_key TEXT NOT NULL UNIQUE,
    setting_value TEXT NOT NULL,
    is_secret INTEGER DEFAULT 0,
    description TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- 23. WEBHOOK MESSAGE DEDUPLICATION (Section 14)
CREATE TABLE IF NOT EXISTS message_dedup (
    meta_message_id TEXT PRIMARY KEY,
    received_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- INDEXES FOR MAXIMUM QUERY PERFORMANCE (Section 30)
CREATE INDEX IF NOT EXISTS idx_admins_email ON admins(email);
CREATE INDEX IF NOT EXISTS idx_admins_role ON admins(role_id);
CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_conversations_phone ON conversations(phone);
CREATE INDEX IF NOT EXISTS idx_conversations_status ON conversations(status);
CREATE INDEX IF NOT EXISTS idx_conversations_agent ON conversations(assigned_agent_id);
CREATE INDEX IF NOT EXISTS idx_messages_phone ON messages(conversation_phone);
CREATE INDEX IF NOT EXISTS idx_messages_created ON messages(created_at);
CREATE INDEX IF NOT EXISTS idx_bookings_status ON bookings(status);
CREATE INDEX IF NOT EXISTS idx_bookings_date ON bookings(booking_date);
CREATE INDEX IF NOT EXISTS idx_bookings_phone ON bookings(customer_phone);
CREATE INDEX IF NOT EXISTS idx_bot_menu_items_menu ON bot_menu_items(menu_id);
CREATE INDEX IF NOT EXISTS idx_bot_replies_trigger ON bot_replies(trigger_value);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, is_read);
