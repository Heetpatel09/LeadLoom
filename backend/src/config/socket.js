import jwt from 'jsonwebtoken';
import { Server } from 'socket.io';
import User from '../models/User.js';

let socketServer;

export const initializeSocket = (httpServer) => {
  socketServer = new Server(httpServer, {
    cors: { origin: process.env.CLIENT_URL || 'http://localhost:5173' }
  });
  socketServer.use(async (socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || !process.env.JWT_SECRET) return next(new Error('Authentication required'));
    let decoded;
    try {
      decoded = jwt.verify(token, process.env.JWT_SECRET);
    } catch {
      return next(new Error('Authentication required'));
    }
    try {
      const user = await User.findById(decoded.id).select('_id isActive');
      if (!user?.isActive) return next(new Error('Authentication required'));
      socket.data.userId = user._id.toString();
      next();
    } catch (error) {
      console.error('Socket user lookup failed:', error.message);
      next(new Error('Authentication service unavailable'));
    }
  });
  socketServer.on('connection', (socket) => {
    socket.join(`user:${socket.data.userId}`);
  });
  return socketServer;
};

export const emitToUser = (userId, event, payload) => {
  if (!socketServer || !userId) return false;
  socketServer.to(`user:${userId}`).emit(event, payload);
  return true;
};

export const closeSocket = async () => {
  if (!socketServer) return;
  const current = socketServer;
  socketServer = null;
  await new Promise((resolve) => current.close(resolve));
};
