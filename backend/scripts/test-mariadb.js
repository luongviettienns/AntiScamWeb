import * as mariadb from 'mariadb';

async function testFull() {
  const pool = mariadb.createPool({
    host: '127.0.0.1', 
    user: 'root', 
    password: '',
    database: 'antiscam',
    connectionLimit: 1
  });

  let conn;
  try {
    conn = await pool.getConnection();

    // Find the test user ID
    const rows = await conn.query("SELECT id FROM users WHERE email='test@antiscam.local'");
    const userId = rows[0]?.id;

    if (!userId) {
      console.log('User not found in DB');
      return;
    }

    // Insert approved report directly using raw SQL
    const approvedId = 'c_test_' + Date.now();
    const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

    await conn.query(`
      INSERT INTO approved_scam_phones (id, normalized_phone, display_phone_number, primary_scam_tactic, approved_by_user_id, created_at, updated_at) 
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE primary_scam_tactic = VALUES(primary_scam_tactic)
    `, [approvedId, '0987654321', '0987654321', 'Giả danh công an đòi nộp phạt (Test RAG)', userId, now, now]);
    
    console.log('Raw DB insert successful.');
  } catch (err) {
    console.error('DB Error:', err);
  } finally {
    if (conn) conn.release();
    pool.end();
  }

  // Now, test the chat via HTTP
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
    body: JSON.stringify({ title: 'Test Chatbot RAG' })
  });
  const convData = await convRes.json();
  const convId = convData.data.id;

  console.log('Conversation created:', convId);

  // Send message using RAG mode
  console.log('Asking chatbot...');
  const msgRes = await fetch(`http://127.0.0.1:4001/api/conversations/${convId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({
      content: 'Chao bot, hom nay co phai so dien thoai 0987654321 la lua dao khong?',
      mode: 'RAG'
    })
  });
  const msgData = await msgRes.json();
  
  if (msgData.success) {
    const analysis = msgData.data.analyses[0] || {};
    console.log('\n--- Chatbot Response ---');
    console.log('Content:', msgData.data.assistantMessage.content);
    console.log('Risk Level:', analysis.riskLevel);
    console.log('Evidence:', JSON.stringify(analysis.evidence, null, 2));
  } else {
    console.log('Failed:', msgData);
  }
}

testFull();
