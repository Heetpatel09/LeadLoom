import { Router } from 'express';
import { getMe, loginUser, logoutUser, registerUser, updateMe, updatePassword } from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';
import { requireFields } from '../middleware/validationMiddleware.js';

const router = Router();
router.post('/register', requireFields('name', 'email', 'password'), registerUser);
router.post('/login', requireFields('email', 'password'), loginUser);
router.post('/logout', logoutUser);
router.get('/me', protect, getMe);
router.put('/me', protect, updateMe);
router.put('/password', protect, updatePassword);
export default router;
