const bcrypt = require('bcryptjs');
const mongoose = require('mongoose');

// Direct connection string - no dotenv needed
mongoose.connect('mongodb+srv://apexadmin:loIBGblU1LwtL6bU@eduai-cluster.iqiavg3.mongodb.net/apexgaming?retryWrites=true&w=majority&appName=EduAI-Cluster')
.then(async () => {
  console.log('Connected!');

  const db = mongoose.connection.db;
  const admins = db.collection('admins');

  // Delete old
  await admins.deleteMany({ username: 'apexowner' });

  // Hash new password
  const hashed = await bcrypt.hash('Apex@27091504', 12);

  // Insert fresh
  await admins.insertOne({
    username: 'apexowner',
    password: hashed,
    role: 'superadmin',
    createdAt: new Date()
  });

  console.log('✅ Admin fixed!');
  console.log('Username: apexowner');
  console.log('Password: Apex@27091504');
  process.exit(0);
})
.catch(err => {
  console.error('Error:', err.message);
  process.exit(1);
});