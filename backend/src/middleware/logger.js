const requestLogger = (req, res, next) => {
  const startTime = Date.now();
  const { method, originalUrl } = req;

  res.on('finish', () => {
    const elapsed = Date.now() - startTime;
    const status = res.statusCode;
    const statusColor = status >= 400 ? '❌' : '✅';
    console.log(`[API] ${statusColor} ${method} ${originalUrl} -> ${status} (${elapsed}ms)`);
  });

  next();
};

module.exports = requestLogger;
