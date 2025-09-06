// test-setup.js - ES Module version
console.log('Testing ES Module dependencies...');

try {
    const { default: express } = await import('express');
    const { default: mongoose } = await import('mongoose');
    const { Server } = await import('socket.io');
    const { default: Redis } = await import('ioredis');
    
    console.log('✅ All core dependencies installed successfully with ES modules!');
    console.log('✅ Express version:', express.version || 'loaded');
    console.log('✅ ES modules working correctly!');
} catch (error) {
    console.log('❌ Missing dependency or ES module error:', error.message);
}