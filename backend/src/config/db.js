const mongoose = require('mongoose');

let isConnected = false;

const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/nutrivision';
  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    isConnected = true;
    console.log(`[MongoDB] Connected successfully: ${conn.connection.host}`);
  } catch (err) {
    isConnected = false;
    console.warn(`[MongoDB] Connection failed (${err.message}). Using resilient local in-memory/file fallback for offline development.`);
  }
};

const getDBStatus = () => ({
  connected: isConnected,
  provider: isConnected ? 'mongodb' : 'in-memory-fallback',
});

module.exports = { connectDB, getDBStatus };
