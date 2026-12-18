const mongoose = require('mongoose');

const connectDB = async () => {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/nutrivision';
  try {
    const conn = await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 3000,
    });
    console.log(`[MongoDB] Connected successfully: ${conn.connection.host}`);
    return true;
  } catch (err) {
    console.warn(`[MongoDB] Connection failed (${err.message}). Using resilient local in-memory/file fallback for offline development.`);
    return false;
  }
};

const getDBStatus = () => {
  const connected = mongoose.connection.readyState === 1;
  return {
    connected,
    provider: connected ? 'mongodb' : 'in-memory-fallback',
  };
};

module.exports = { connectDB, getDBStatus };
