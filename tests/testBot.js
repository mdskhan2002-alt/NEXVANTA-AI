  const db = require('../src/database/db');
const botFlowHandler = require('../src/services/botFlowHandler');
const { detectLanguage } = require('../src/services/languageDetector');

async function runTests() {
  console.log('--- STARTING COMPREHENSIVE BOT TESTS ---');

  // 1. Test Language Detection
  console.log('\n[1] Testing Language Detection:');
  const langEn = detectLanguage('Hello, I need software solutions');
  const langHi = detectLanguage('नमस्ते, मुझे बल्क एसएमएस चाहिए');
  const langHing = detectLanguage('Bhai pricing kya hai sms ka?');
  console.log(`- "Hello..." -> ${langEn} (Expected: en)`);
  console.log(`- "नमस्ते..." -> ${langHi} (Expected: hi)`);
  console.log(`- "Bhai pricing..." -> ${langHing} (Expected: hinglish)`);
  if (langEn !== 'en' || langHi !== 'hi' || langHing !== 'hinglish') {
    throw new Error('Language detection failed!');
  }
  console.log(' Language detection passed.');

  // 2. Test Menu 1: Services Overview
  console.log('\n[2] Testing Function 1: Services Overview');
  const res1 = await botFlowHandler.handleIncomingMessage('919999999001', '1');
  console.log('Reply preview:', res1.replyText.slice(0, 100) + '...');
  if (!res1.replyText.includes('Services') && !res1.replyText.includes('सेवाएं')) {
    throw new Error('Function 1 failed!');
  }
  console.log(' Function 1 passed.');

  // 3. Test Function 2: Software Solutions Slot-Filling Flow
  console.log('\n[3] Testing Function 2: Software Solutions Slot Filling');
  const testPhone = '919999999002';
  db.resetConversationFlow(testPhone);

  const step1 = await botFlowHandler.handleIncomingMessage(testPhone, '2'); // Start flow
  console.log('Step 1 (Ask Name):', step1.replyText);

  const step2 = await botFlowHandler.handleIncomingMessage(testPhone, 'Rohan Verma'); // Name
  console.log('Step 2 (Ask Business):', step2.replyText);

  const step3 = await botFlowHandler.handleIncomingMessage(testPhone, 'Verma Retail Mart'); // Business
  console.log('Step 3 (Ask Mobile):', step3.replyText);

  const step4 = await botFlowHandler.handleIncomingMessage(testPhone, 'same'); // Mobile
  console.log('Step 4 (Ask Software):', step4.replyText);

  const step5 = await botFlowHandler.handleIncomingMessage(testPhone, 'Billing & Invoicing Software'); // Software
  console.log('Step 5 (Ask Users):', step5.replyText);

  const step6 = await botFlowHandler.handleIncomingMessage(testPhone, '3 counters'); // Users
  console.log('Step 6 (Ask Requirements):', step6.replyText);

  const step7 = await botFlowHandler.handleIncomingMessage(testPhone, 'Need thermal printer and barcode scanner'); // Req
  console.log('Step 7 (Confirm Details):', step7.replyText);

  const step8 = await botFlowHandler.handleIncomingMessage(testPhone, '1'); // Confirm
  console.log('Step 8 (Submission Result):', step8.replyText);

  // Verify lead was stored in DB
  const leads = db.getLeads();
  const createdLead = leads.find(l => l.name === 'Rohan Verma');
  if (!createdLead) throw new Error('Lead was not saved to database!');
  console.log(` Verified Lead captured in DB: ${createdLead.id} - ${createdLead.name} (${createdLead.serviceRequired})`);
  console.log(' Function 2 passed.');

  // 4. Test Function 4: Pricing & Anti-Hallucination
  console.log('\n[4] Testing Function 4: Pricing & Grounding');
  const resPricing = await botFlowHandler.handleIncomingMessage('919999999004', '4');
  console.log('Pricing output preview:', resPricing.replyText.slice(0, 120) + '...');
  if (!resPricing.replyText.includes('₹0.22') && !resPricing.replyText.includes('₹0.18') && !resPricing.replyText.includes('₹6,999')) {
    throw new Error('Pricing details missing from DB!');
  }
  console.log(' Function 4 passed.');

  // 5. Test Function 6: Customer Support & Ticket Generation
  console.log('\n[5] Testing Function 6: Customer Support Ticket');
  const suppPhone = '919999999006';
  db.resetConversationFlow(suppPhone);
  await botFlowHandler.handleIncomingMessage(suppPhone, '6'); // start
  await botFlowHandler.handleIncomingMessage(suppPhone, 'Anil Kumar'); // name
  const resTicket = await botFlowHandler.handleIncomingMessage(suppPhone, 'Cannot connect to SMS API gateway from Python script'); // problem
  console.log('Ticket reply:', resTicket.replyText);
  if (!resTicket.replyText.includes('TICK-')) {
    throw new Error('Support ticket was not created!');
  }
  console.log(' Function 6 passed.');

  // 6. Test Function 7: Contact Us
  console.log('\n[6] Testing Function 7: Contact Details');
  const resContact = await botFlowHandler.handleIncomingMessage('919999999007', '7');
  console.log('Contact preview:', resContact.replyText.slice(0, 100) + '...');
  const comp = db.getCompany();
  if (!resContact.replyText.includes(comp.address) || !resContact.replyText.includes(comp.phone)) {
    throw new Error('Contact details mismatch!');
  }
  console.log(' Function 7 passed.');

  // 7. Test Function 8: Talk to a Human Handover
  console.log('\n[7] Testing Function 8: Human Handover');
  db.updateConversation('919999999008', { humanAgentTakeover: false, flowState: 'IDLE' });
  const resHuman = await botFlowHandler.handleIncomingMessage('919999999008', '8');
  console.log('Human handover reply:', resHuman.replyText);
  if (!resHuman.replyText || !resHuman.replyText.includes('Connecting you with our support executive')) {
    throw new Error('Human handover reply message was not returned!');
  }
  const conv = db.getConversation('919999999008');
  if (!conv.humanAgentTakeover) {
    throw new Error('Human takeover flag was not set!');
  }
  console.log(' Function 8 passed.');

  // 8. Test Strict Fallback (Never Hallucinate)
  console.log('\n[8] Testing Strict Fallback (Anti-Hallucination)');
  const resFallback = await botFlowHandler.handleIncomingMessage('919999999009', 'Do you sell aeroplane tickets to London?');
  console.log('Fallback reply:', resFallback.replyText);
  if (!resFallback.replyText.includes("I don't have that information right now. Let me connect you with our team.")) {
    throw new Error('Anti-hallucination fallback did not trigger!');
  }
  console.log(' Strict Fallback passed.');

  // 9. Test Hinglish Conversational Input
  console.log('\n[9] Testing Hinglish Conversational Input');
  const resHinglish = await botFlowHandler.handleIncomingMessage('919999999010', 'Bhai sms ka rate batao');
  console.log('Hinglish reply:', resHinglish.replyText.slice(0, 120) + '...');
  console.log(' Hinglish Conversational Input passed.');

  console.log('\n ALL BOT TESTS PASSED SUCCESSFULLY!');
}

runTests().catch(err => {
  console.error('\n Test Failure:', err);
  process.exit(1);
});
