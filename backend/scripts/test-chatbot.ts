import { prisma } from '../src/config/prisma.ts';

async function main() {
  const user = await prisma.user.findFirst({
    where: { email: 'test@antiscam.local' }
  });

  if (!user) {
    console.log('User not found');
    return;
  }

  // Update user role to ADMIN
  await prisma.user.update({
    where: { id: user.id },
    data: { role: 'ADMIN' }
  });
  console.log('User role updated to ADMIN');

  // Find the PENDING report for 0987654321
  const report = await prisma.scamPhoneReport.findFirst({
    where: { normalizedPhone: '0987654321', status: 'PENDING' }
  });

  if (report) {
    const approved = await prisma.approvedScamPhone.upsert({
      where: { normalizedPhone: '0987654321' },
      update: {
        primaryScamTactic: report.scamTactic,
        latestReportId: report.id,
      },
      create: {
        normalizedPhone: '0987654321',
        displayPhoneNumber: '0987654321',
        primaryScamTactic: report.scamTactic,
        approvedByUserId: user.id,
        latestReportId: report.id,
      }
    });

    await prisma.scamPhoneReport.update({
      where: { id: report.id },
      data: {
        status: 'APPROVED',
        reviewedByUserId: user.id,
        reviewNote: 'Approved for test',
        reviewedAt: new Date(),
        approvedPhoneId: approved.id
      }
    });
    console.log('Report approved successfully');
  }

  // Now, let's test the chat via HTTP
  const loginRes = await fetch('http://127.0.0.1:4001/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'test@antiscam.local', password: 'StrongPass123!' })
  });
  const loginData = await loginRes.json();
  const token = loginData.data?.tokens?.accessToken;

  if (!token) {
    console.log('Login failed:', loginData);
    return;
  }

  // Create conversation
  const convRes = await fetch('http://127.0.0.1:4001/api/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ title: 'Test Scam Number' })
  });
  const convData = await convRes.json();
  const convId = convData.data.id;

  console.log('Conversation created:', convId);

  // Send message using RAG mode
  console.log('Sending message to chatbot...');
  const msgRes = await fetch(`http://127.0.0.1:4001/api/conversations/${convId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({
      content: 'Cho hỏi số điện thoại 0987654321 có phải lừa đảo không?',
      mode: 'RAG'
    })
  });
  const msgData = await msgRes.json();
  
  if (msgData.success) {
    const analysis = msgData.data.analyses[0] || {};
    console.log('\n--- Chatbot Response ---');
    console.log('Content:', msgData.data.assistantMessage.content);
    console.log('Risk Level:', analysis.riskLevel);
    console.log('Suspicious Signs:', JSON.stringify(analysis.suspiciousSigns, null, 2));
    console.log('Evidence:', JSON.stringify(analysis.evidence, null, 2));
  } else {
    console.log('Failed:', msgData);
  }
}

main().catch(console.error).finally(() => prisma.$disconnect());
