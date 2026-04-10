import * as mariadb from 'mariadb';

async function main() {
  const pool = mariadb.createPool({
    host: '127.0.0.1', 
    user: 'root', 
    password: '123456',
    database: 'antiscamdb',
    connectionLimit: 1
  });

  let conn;
  try {
    conn = await pool.getConnection();

    const rows = await conn.query("SELECT id FROM users WHERE email='test@antiscam.local'");
    const userId = rows[0]?.id;

    if (!userId) {
      console.log('User not found in DB');
    } else {
      const approvedId = 'c_test_' + Date.now();
      const now = new Date().toISOString().slice(0, 19).replace('T', ' ');

      await conn.query(`
        INSERT INTO approved_scam_phones (id, normalized_phone, display_phone_number, primary_scam_tactic, approved_by_user_id, created_at, updated_at) 
        VALUES (?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE primary_scam_tactic = VALUES(primary_scam_tactic)
      `, [approvedId, '0987654321', '0987654321', 'Giả danh công an đòi nộp phạt (Test RAG)', userId, now, now]);
      
      console.log('Raw DB insert successful.');
    }
  } catch (err) {
    console.error('DB Error:', err);
  } finally {
    if (conn) conn.release();
    pool.end();
  }

  // HTTP Chat test
  const loginRes = await fetch('http://127.0.0.1:4001/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'test@antiscam.local', password: 'StrongPass123!' })
  });
  const loginData = await loginRes.json();
  const token = loginData.data?.tokens?.accessToken;

  if (!token) return console.log('Login failed');

  const convRes = await fetch('http://127.0.0.1:4001/api/conversations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({ title: 'Test Chatbot RAG' })
  });
  const convData = await convRes.json();
  const convId = convData.data.id;

  console.log('Conversation created:', convId);

  console.log('Asking chatbot...');
  const msgRes = await fetch(`http://127.0.0.1:4001/api/conversations/${convId}/messages`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
    body: JSON.stringify({
      content: 'Cho hỏi số 0987654321 có dấu hiệu lừa đảo không?',
      mode: 'RAG', // Use RAG since the endpoint expects AnalysisMode in uppercase, but wait, the previous code uses uppercase AnalysisMode
      attachments: []
    })
  });
  const msgData = await msgRes.json();
  
  if (msgData.success) {
    const analysis = msgData.data.analyses ? msgData.data.analyses[0] : {};
    console.log('\n--- Chatbot Response ---');
    console.log('Content:', msgData.data.assistantMessage?.content);
    console.log('Risk Level:', analysis?.riskLevel);
    console.log('Evidence:', JSON.stringify(analysis?.evidence, null, 2));
  } else {
    // If it fails with RAG, retry with 'rag'
    if (msgData.error?.code === 'VALIDATION_ERROR') {
      console.log('Trying mode "rag" lowercase...');
      const msgRes2 = await fetch(`http://127.0.0.1:4001/api/conversations/${convId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({
          content: 'Cho hỏi số 0987654321 có dấu hiệu lừa đảo không?',
          mode: 'rag',
          attachments: []
        })
      });
      const msgData2 = await msgRes2.json();
      if (msgData2.success) {
        const analysis2 = msgData2.data.analyses ? msgData2.data.analyses[0] : {};
        console.log('\n--- Chatbot Response (Lowercase mode) ---');
        console.log('Content:', msgData2.data.assistantMessage?.content);
        console.log('Risk Level:', analysis2?.riskLevel);
        console.log('Evidence:', JSON.stringify(analysis2?.evidence, null, 2));
      } else {
        console.log('Chat failed again:', JSON.stringify(msgData2, null, 2));
      }
    } else {
      console.log('Chat failed:', JSON.stringify(msgData, null, 2));
    }
  }
}

main().catch(console.error);
