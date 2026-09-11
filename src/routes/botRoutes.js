const express = require('express');
const router = express.Router();
const db = require('../database/db');
const { authenticateAdmin, requirePermission, auditLog } = require('../middleware/auth');

router.use(authenticateAdmin);

// -------------------------------------------------------------
// 1. BOT OVERVIEW & WELCOME CONFIG (/api/bot)
// -------------------------------------------------------------
router.get('/', (req, res) => {
  const config = db.getBotConfig();
  const menus = db.getBotMenus();
  const replies = db.getBotReplies();
  res.json({
    success: true,
    bot: {
      active: config.aiEnabled,
      provider: config.aiProvider,
      welcomeMessage: config.welcomeMessage,
      fallbackMessage: config.fallbackMessage,
      humanHandoverMessage: config.humanHandoverMessage,
      menuCount: menus.length,
      replyCount: replies.length
    }
  });
});

router.put('/welcome', requirePermission('manage_bot'), (req, res) => {
  const { en, hi, hinglish } = req.body;
  const config = db.getBotConfig();
  const oldVal = { ...config.welcomeMessage };

  if (!config.welcomeMessage) config.welcomeMessage = {};
  if (en) config.welcomeMessage.en = en;
  if (hi) config.welcomeMessage.hi = hi;
  if (hinglish) config.welcomeMessage.hinglish = hinglish;

  db.updateBotConfig({ welcomeMessage: config.welcomeMessage });
  auditLog(req, 'WELCOME_MESSAGE_UPDATED', 'bot_settings', null, oldVal, config.welcomeMessage);

  res.json({ success: true, welcomeMessage: config.welcomeMessage });
});

router.put('/fallback', requirePermission('manage_bot'), (req, res) => {
  const { en, hi, hinglish } = req.body;
  const config = db.getBotConfig();
  const oldVal = { ...config.fallbackMessage };

  if (!config.fallbackMessage) config.fallbackMessage = {};
  if (en) config.fallbackMessage.en = en;
  if (hi) config.fallbackMessage.hi = hi;
  if (hinglish) config.fallbackMessage.hinglish = hinglish;

  db.updateBotConfig({ fallbackMessage: config.fallbackMessage });
  auditLog(req, 'FALLBACK_MESSAGE_UPDATED', 'bot_settings', null, oldVal, config.fallbackMessage);

  res.json({ success: true, fallbackMessage: config.fallbackMessage });
});

// -------------------------------------------------------------
// 2. DYNAMIC BOT BUILDER MENUS (/api/bot/menus)
// -------------------------------------------------------------
router.get('/menus', (req, res) => {
  const menus = db.getBotMenus();
  res.json({ success: true, count: menus.length, menus });
});

router.post('/menus', requirePermission('manage_bot'), (req, res) => {
  const { menuKey, title, titleHi, titleHinglish, description, headerText, footerText } = req.body;
  if (!menuKey || !title) {
    return res.status(400).json({ success: false, error: 'menuKey and title are required' });
  }

  const menu = db.createBotMenu({ menuKey, title, titleHi, titleHinglish, description, headerText, footerText });
  auditLog(req, 'BOT_MENU_CREATED', 'bot_menus', menu.id, null, { menuKey, title });
  res.status(201).json({ success: true, menu });
});

router.put('/menus/:id', requirePermission('manage_bot'), (req, res) => {
  const updated = db.updateBotMenu(req.params.id, req.body);
  auditLog(req, 'BOT_MENU_UPDATED', 'bot_menus', req.params.id, null, req.body);
  res.json({ success: true, menu: updated });
});

router.delete('/menus/:id', requirePermission('manage_bot'), (req, res) => {
  db.deleteBotMenu(req.params.id);
  auditLog(req, 'BOT_MENU_DELETED', 'bot_menus', req.params.id);
  res.json({ success: true, message: 'Menu deleted' });
});

// Menu Items (Submenus & Buttons)
router.post('/menus/:id/items', requirePermission('manage_bot'), (req, res) => {
  const { label, labelHi, labelHinglish, actionType, actionPayload, parentItemId, orderIndex } = req.body;
  if (!label || !actionType) {
    return res.status(400).json({ success: false, error: 'label and actionType are required' });
  }

  const item = db.createMenuItem({
    menuId: req.params.id,
    label,
    labelHi,
    labelHinglish,
    actionType,
    actionPayload,
    parentItemId,
    orderIndex
  });

  auditLog(req, 'BOT_MENU_ITEM_CREATED', 'bot_menu_items', item.id, null, { label, actionType });
  res.status(201).json({ success: true, item });
});

router.put('/menus/items/:itemId', requirePermission('manage_bot'), (req, res) => {
  const updated = db.updateMenuItem(req.params.itemId, req.body);
  auditLog(req, 'BOT_MENU_ITEM_UPDATED', 'bot_menu_items', req.params.itemId, null, req.body);
  res.json({ success: true, item: updated });
});

router.delete('/menus/items/:itemId', requirePermission('manage_bot'), (req, res) => {
  db.deleteMenuItem(req.params.itemId);
  auditLog(req, 'BOT_MENU_ITEM_DELETED', 'bot_menu_items', req.params.itemId);
  res.json({ success: true, message: 'Menu item deleted' });
});

router.post('/menus/reorder', requirePermission('manage_bot'), (req, res) => {
  const { items } = req.body; // array of { id, orderIndex }
  if (Array.isArray(items)) {
    db.reorderMenuItems(items);
  }
  res.json({ success: true, message: 'Items reordered successfully' });
});

// -------------------------------------------------------------
// 3. AUTO REPLIES MANAGER (/api/bot/replies)
// -------------------------------------------------------------
router.get('/replies', (req, res) => {
  const replies = db.getBotReplies();
  res.json({ success: true, count: replies.length, replies });
});

router.post('/replies', requirePermission('manage_replies'), (req, res) => {
  const { title, triggerType, triggerMatch, triggerValue, responseType, responseContent, responseContentHi, responseContentHinglish, mediaUrl, buttonsJson, isActive } = req.body;

  if (!triggerValue || !responseContent) {
    return res.status(400).json({ success: false, error: 'triggerValue and responseContent are required' });
  }

  const reply = db.createBotReply({
    title,
    triggerType,
    triggerMatch,
    triggerValue,
    responseType,
    responseContent,
    responseContentHi,
    responseContentHinglish,
    mediaUrl,
    buttonsJson,
    isActive
  });

  auditLog(req, 'AUTO_REPLY_CREATED', 'bot_replies', reply.id, null, { triggerValue, title });
  res.status(201).json({ success: true, reply });
});

router.put('/replies/:id', requirePermission('manage_replies'), (req, res) => {
  const updated = db.updateBotReply(req.params.id, req.body);
  auditLog(req, 'AUTO_REPLY_UPDATED', 'bot_replies', req.params.id, null, req.body);
  res.json({ success: true, reply: updated });
});

router.delete('/replies/:id', requirePermission('manage_replies'), (req, res) => {
  db.deleteBotReply(req.params.id);
  auditLog(req, 'AUTO_REPLY_DELETED', 'bot_replies', req.params.id);
  res.json({ success: true, message: 'Auto reply deleted' });
});

module.exports = router;
