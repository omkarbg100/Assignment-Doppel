const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const config = require('../config/env');
const logger = require('../utils/logger');
const { AppError } = require('../utils/errors');
const {
  registerSchema,
  loginSchema,
  updateProfileSchema,
} = require('../validators/userValidators');
const {
  getCachedProfile,
  setCachedProfile,
  invalidateCachedProfile,
} = require('../services/redisClient');

function signToken(user) {
  return jwt.sign(
    {
      sub: user._id.toString(),
      email: user.email,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn }
  );
}

function resolveUserId(req) {
  const headerUserId = req.headers['x-user-id'];
  if (headerUserId) return headerUserId;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const payload = jwt.verify(authHeader.slice(7), config.jwtSecret);
      return payload.sub;
    } catch (_err) {
      throw new AppError(401, 'Invalid or expired authentication token', 'UNAUTHORIZED');
    }
  }
  throw new AppError(401, 'Authentication required', 'UNAUTHORIZED');
}

async function register(req, res, next) {
  try {
    const input = registerSchema.parse(req.body);

    const existing = await User.findOne({ email: input.email }).lean();
    if (existing) {
      throw new AppError(409, 'Email is already registered', 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(input.password, config.bcryptSaltRounds);
    const user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash,
      phone: input.phone ?? null,
      timezone: input.timezone || 'UTC',
      notificationPreferences: {
        email: input.notificationPreferences?.email ?? true,
        push: input.notificationPreferences?.push ?? true,
        sms: input.notificationPreferences?.sms ?? false,
      },
    });

    const profile = user.toPublicProfile();
    await setCachedProfile(profile);
    const token = signToken(user);

    logger.info('User registered', { userId: profile.id });
    res.status(201).json({
      success: true,
      data: { user: profile, token },
    });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const input = loginSchema.parse(req.body);
    const user = await User.findOne({ email: input.email }).select('+passwordHash');
    if (!user) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const matches = await bcrypt.compare(input.password, user.passwordHash);
    if (!matches) {
      throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS');
    }

    const profile = user.toPublicProfile();
    await setCachedProfile(profile);
    const token = signToken(user);

    logger.info('User logged in', { userId: profile.id });
    res.json({
      success: true,
      data: { user: profile, token },
    });
  } catch (err) {
    next(err);
  }
}

async function getProfile(req, res, next) {
  try {
    const userId = resolveUserId(req);
    const cached = await getCachedProfile(userId);
    if (cached) {
      return res.json({ success: true, data: cached, cached: true });
    }

    const user = await User.findById(userId);
    if (!user) {
      throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const profile = user.toPublicProfile();
    await setCachedProfile(profile);
    return res.json({ success: true, data: profile, cached: false });
  } catch (err) {
    return next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const userId = resolveUserId(req);
    const input = updateProfileSchema.parse(req.body);

    const user = await User.findById(userId);
    if (!user) {
      throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
    }

    if (input.name !== undefined) user.name = input.name;
    if (input.phone !== undefined) user.phone = input.phone;
    if (input.timezone !== undefined) user.timezone = input.timezone;
    if (input.notificationPreferences) {
      user.notificationPreferences = {
        ...user.notificationPreferences.toObject(),
        ...input.notificationPreferences,
      };
    }

    await user.save();
    const profile = user.toPublicProfile();
    await invalidateCachedProfile(userId);
    await setCachedProfile(profile);

    logger.info('User profile updated', { userId });
    return res.json({ success: true, data: profile });
  } catch (err) {
    return next(err);
  }
}

async function getUserById(req, res, next) {
  try {
    const { id } = req.params;
    const cached = await getCachedProfile(id);
    if (cached) {
      return res.json({ success: true, data: cached, cached: true });
    }

    const user = await User.findById(id);
    if (!user) {
      throw new AppError(404, 'User not found', 'USER_NOT_FOUND');
    }

    const profile = user.toPublicProfile();
    await setCachedProfile(profile);
    return res.json({ success: true, data: profile, cached: false });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  getUserById,
};
