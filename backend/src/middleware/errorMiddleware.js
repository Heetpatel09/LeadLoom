import mongoose from 'mongoose';

export const notFound = (req, res) => res.status(404).json({ error: { message: 'Route not found' } });

export const errorHandler = (err, req, res, next) => {
  let status = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  if (err instanceof mongoose.Error.CastError) { status = 400; message = 'Invalid identifier'; }
  if (err?.code === 11000) { status = 409; message = 'A record with this value already exists'; }
  if (err.name === 'ValidationError') { status = 400; message = Object.values(err.errors).map((e) => e.message).join(', '); }
  if (status >= 500) message = 'Internal server error';
  res.status(status).json({ error: { message } });
};
