// index.js - ES Module version
import express from 'express';
import { createServer } from 'http';
import { Server as SocketServer } from 'socket.io';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import session from 'express-session';
import dotenv from 'dotenv';

// Load environment variables FIRST
dotenv.config();

// Import configurations AFTER dotenv
import connectDB from './config/database.js';
import { connectRedis } from './config/redis.js';
import passport from './config/passport.js';  // Re-enabled

// Import routes
import authRoutes from './routes/auth.js';     // Re-enabled
import userRoutes from './routes/users.js';   // Re-enabled
import eventRoutes from './routes/events.js';
import orderRoutes from './routes/orders.js';
import tradeRoutes from './routes/trades.js';
import adminRoutes from './routes/admin.js';
import { logEventStatus } from './utils/debugLogger.js';
import Event from './models/Event.js';

const app = express();
const server = createServer(app);

// Socket.IO setup
const io = new SocketServer(server, {
    cors: {
        origin: process.env.NODE_ENV === 'production' ? false : "*",
        methods: ["GET", "POST"]
    },
    pingTimeout: parseInt(process.env.WEBSOCKET_PING_TIMEOUT) || 60000,
    pingInterval: parseInt(process.env.WEBSOCKET_PING_INTERVAL) || 25000
});

// Middleware
app.use(helmet({
    contentSecurityPolicy: false, // Disable for development
}));
app.use(compression());
app.use(cors({
    origin: process.env.NODE_ENV === 'production' ? false : true,
    credentials: true
}));
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Session middleware for passport
app.use(session({
    secret: process.env.SESSION_SECRET || 'opinion-trading-session-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// Initialize passport
app.use(passport.initialize());    // Re-enabled
app.use(passport.session());       // Re-enabled

// Basic health check
app.get('/health', (req, res) => {
    res.json({ 
        status: 'healthy',
        environment: process.env.NODE_ENV,
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        connections: io.engine.clientsCount
    });
});

// Basic route
app.get('/', (req, res) => {
    res.json({
        message: 'Opinion Trading Platform API',
        version: '1.0.0',
        status: 'running',
        endpoints: {
            health: '/health',
            auth: '/api/auth/*',
            users: '/api/users/*',
            events: '/api/events/*',
            orders: '/api/orders/*',
            trades: '/api/trades/*',
            admin: '/api/admin/*'
        }
    });
});

// API Routes
app.use('/api/auth', authRoutes);  // Re-enabled
app.use('/api/users', userRoutes);  // Re-enabled
app.use('/api/events', eventRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/trades', tradeRoutes);
app.use('/api/admin', adminRoutes);

// 404 handler for API routes
app.use('/api/*', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'API endpoint not found',
        timestamp: new Date().toISOString()
    });
});

// Global error handler
app.use((error, req, res, next) => {
    console.error('Global error handler:', error);
    res.status(500).json({
        success: false,
        message: process.env.NODE_ENV === 'production' ? 'Internal server error' : error.message,
        timestamp: new Date().toISOString()
    });
});

// Initialize connections and start server
const startServer = async () => {
    try {
        // Connect to databases
        await connectDB();         // MongoDB through Compass
        await connectRedis();      // Redis on default port 6379
        
        const PORT = process.env.PORT || 5000;
        
        server.listen(PORT, async () => {
            console.log(`🚀 Server running on port ${PORT}`);
            console.log(`📦 Using ES Modules`);
            console.log(`🌐 Environment: ${process.env.NODE_ENV}`);
            console.log(`💰 Trading platform initialized`);
            console.log(`🔗 Health check: http://localhost:${PORT}/health`);

            // --- [DEBUG LOG] ---
            // Log the status of all events on startup
            try {
                const allEvents = await Event.find({});
                if (allEvents.length > 0) {
                    console.log('\n--- [INITIAL EVENT STATUS ON STARTUP] ---');
                    allEvents.forEach(event => {
                        logEventStatus(event, 'Server Startup');
                    });
                } else {
                    console.log('\n--- [INITIAL EVENT STATUS ON STARTUP] ---');
                    console.log('No events found in the database.');
                    console.log('-----------------------------------------');
                }
            } catch (err) {
                console.error('Error fetching events for startup log:', err);
            }
            // --- [END DEBUG LOG] ---
        });
        
    } catch (error) {
        console.error('❌ Failed to start server:', error.message);
        process.exit(1);
    }
};

// Start the server
startServer();

export { app, server, io };