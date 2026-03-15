const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');

// Load environment variables
dotenv.config();

// Import routes
const authRoutes = require('./routes/auth');
const leadRoutes = require('./routes/leads');

// Initialize Express app
const app = express();

// Middleware
app.use(cors());                    // Enable CORS for all routes
app.use(express.json());            // Parse JSON bodies
app.use(express.urlencoded({ extended: true })); // Parse URL-encoded bodies

// Request logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Routes
app.use('/api/auth', authRoutes);    // Authentication routes
app.use('/api/leads', leadRoutes);   // Lead management routes

// Test route
app.get('/api/test', (req, res) => {
  res.json({ 
    message: '🚀 CRM Server is running!',
    timestamp: new Date().toISOString(),
    status: 'healthy'
  });
});

// Root route
app.get('/', (req, res) => {
  res.json({ 
    name: 'CRM API',
    version: '1.0.0',
    endpoints: {
      test: '/api/test',
      auth: {
        register: '/api/auth/register (POST)',
        login: '/api/auth/login (POST)'
      },
      leads: {
        getAll: '/api/leads (GET)',
        create: '/api/leads (POST)',
        updateStatus: '/api/leads/:id/status (PATCH)',
        addNote: '/api/leads/:id/notes (POST)',
        delete: '/api/leads/:id (DELETE)'
      }
    }
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Route not found',
    message: `Cannot ${req.method} ${req.originalUrl}`,
    availableEndpoints: {
      test: '/api/test',
      auth: '/api/auth/register, /api/auth/login',
      leads: '/api/leads'
    }
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err.stack);
  
  // Mongoose validation error
  if (err.name === 'ValidationError') {
    return res.status(400).json({ 
      error: 'Validation Error', 
      details: Object.values(err.errors).map(e => e.message)
    });
  }
  
  // Mongoose duplicate key error
  if (err.code === 11000) {
    return res.status(400).json({ 
      error: 'Duplicate Key Error', 
      message: 'A record with this value already exists'
    });
  }
  
  // JWT errors
  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({ error: 'Invalid token' });
  }
  
  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({ error: 'Token expired' });
  }
  
  // Default error
  res.status(500).json({ 
    error: 'Internal Server Error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
  });
});

// MongoDB connection options - UPDATED for latest Mongoose
const mongooseOptions = {
  autoIndex: true, // Build indexes
  maxPoolSize: 10, // Maintain up to 10 socket connections
  serverSelectionTimeoutMS: 5000, // Keep trying to send operations for 5 seconds
  socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
  family: 4 // Use IPv4, skip trying IPv6
};

// Connect to MongoDB
const connectDB = async () => {
  try {
    // Remove deprecated options - they're now default in Mongoose 7+
    const conn = await mongoose.connect(process.env.MONGODB_URI);
    
    console.log('✅ MongoDB Connected Successfully');
    console.log(`   Host: ${conn.connection.host}`);
    console.log(`   Database: ${conn.connection.name}`);
    console.log(`   Port: ${conn.connection.port}`);
    console.log(`   Mongoose Version: ${mongoose.version}`);
    
    return conn;
  } catch (error) {
    console.error('❌ MongoDB Connection Error:', error.message);
    
    if (error.message.includes('ECONNREFUSED')) {
      console.error('   ⚠️  Make sure MongoDB is running!');
      console.error('   💡 To start MongoDB:');
      console.error('      - Windows: net start MongoDB');
      console.error('      - Mac: brew services start mongodb-community');
      console.error('      - Linux: sudo systemctl start mongod');
    } else if (error.message.includes('authentication failed')) {
      console.error('   ⚠️  Authentication failed. Check your username/password in .env');
    } else if (error.message.includes('ENOTFOUND')) {
      console.error('   ⚠️  Hostname not found. Check your MONGODB_URI in .env');
    }
    
    process.exit(1);
  }
};

// Handle MongoDB connection events
mongoose.connection.on('connected', () => {
  console.log('🟢 Mongoose connected to DB');
});

mongoose.connection.on('error', (err) => {
  console.error('🔴 Mongoose connection error:', err);
});

mongoose.connection.on('disconnected', () => {
  console.log('🟡 Mongoose disconnected');
});

// Graceful shutdown
process.on('SIGINT', async () => {
  await mongoose.connection.close();
  console.log('Mongoose connection closed through app termination');
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await mongoose.connection.close();
  console.log('Mongoose connection closed through app termination');
  process.exit(0);
});

// Start server
const PORT = process.env.PORT || 5000;

const startServer = async () => {
  try {
    // Connect to database first
    await connectDB();
    
    // Then start the server
    const server = app.listen(PORT, () => {
      console.log('\n=================================');
      console.log(`🚀 Server is running!`);
      console.log(`   Port: ${PORT}`);
      console.log(`   Environment: ${process.env.NODE_ENV || 'development'}`);
      console.log(`   Test: http://localhost:${PORT}/api/test`);
      console.log(`   API: http://localhost:${PORT}/api`);
      console.log('=================================\n');
    });

    server.on('error', (error) => {
      if (error.code === 'EADDRINUSE') {
        console.error(`❌ Port ${PORT} is already in use. Please close other applications or change port.`);
      } else {
        console.error('❌ Server error:', error);
      }
      process.exit(1);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
};

// Start the server
startServer();

// Export app for testing
module.exports = app;