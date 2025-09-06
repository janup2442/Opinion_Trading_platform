import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import { BrowserRouter as Router, Routes, Route, Navigate, useNavigate, Link } from 'react-router-dom'
import Box_container from './components/box_container'
import Button_dark from './components/button'
import Navbar from './components/navbar'
import Footer from './components/footer'
import HomePageLayout from './pages/Home/homeLayout'
import SimulatorPageLayout from './pages/simulator/simulatorLayout'
import { useState, useEffect, createContext, useContext } from 'react';
import 'bootstrap/dist/css/bootstrap.min.css';
import axios from 'axios';
import { io } from 'socket.io-client';
import OrderBook from './components/OrderBook';
import TradingPage from './pages/bid/TradingPage';
import LoginPage from './pages/userAuth/loginPage';
import SignupPage from './pages/userAuth/signUpPage';
import Market from './pages/bid/Market';
import HomePage from './pages/Home/homePage';

const darkTheme = createTheme({
  palette: {
    mode: 'dark',
  },
});

// API Base URL
const API_BASE_URL = 'http://localhost:5000/api';
const SOCKET_URL = 'http://localhost:5000';

// Auth Context
const AuthContext = createContext();

// WebSocket Context
const SocketContext = createContext();

const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

const useSocket = () => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};

// Export hooks and constants for use in other components
export { useAuth, useSocket, API_BASE_URL, SOCKET_URL };

// WebSocket Provider
function SocketProvider({ children }) {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);
  const { isAuthenticated } = useAuth();

  useEffect(() => {
    if (isAuthenticated) {
      console.log('🔌 Connecting to WebSocket...');
      const newSocket = io(SOCKET_URL, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 1000
      });

      newSocket.on('connect', () => {
        console.log('✅ Connected to WebSocket');
        setConnected(true);
      });

      newSocket.on('disconnect', () => {
        console.log('❌ Disconnected from WebSocket');
        setConnected(false);
      });

      newSocket.on('reconnect', () => {
        console.log('🔄 Reconnected to WebSocket');
        setConnected(true);
      });

      setSocket(newSocket);

      return () => {
        console.log('🔌 Cleaning up WebSocket connection');
        newSocket.close();
      };
    } else {
      if (socket) {
        console.log('🔌 Disconnecting WebSocket (user logged out)');
        socket.close();
        setSocket(null);
        setConnected(false);
      }
    }
  }, [isAuthenticated]);

  const joinEvent = (eventId) => {
    if (socket && connected) {
      socket.emit('join_event', eventId);
      console.log(`📍 Joining event ${eventId}`);

      // Listen for room confirmation
      socket.once('room_joined', (data) => {
        console.log(`✅ Confirmed joined room for event ${data.eventId}, room size: ${data.roomSize}`);
      });
    }
  };

  const leaveEvent = (eventId) => {
    if (socket && connected) {
      socket.emit('leave_event', eventId);
      console.log(`📤 Left event ${eventId}`);
    }
  };

  return (
    <SocketContext.Provider value={{ socket, connected, joinEvent, leaveEvent }}>
      {children}
    </SocketContext.Provider>
  );
}

// Auth Provider
function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (token) {
      axios.defaults.headers.common['Authorization'] = `Bearer ${token}`;
      fetchProfile();
    } else {
      setIsLoading(false);
    }
  }, [token]);

  const fetchProfile = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/auth/profile`);
      setUser(response.data.data.user);
      setIsLoading(false);
    } catch (error) {
      console.error('Profile fetch failed:', error);
      if (error.response?.status === 401 || error.response?.status === 403) {
        console.log('Token is invalid, logging out');
        logout();
      } else {
        console.log('Profile fetch failed but token might be valid, retrying...');
        setIsLoading(false);
      }
    }
  };

  const login = async (email, password) => {
    try {
      const response = await axios.post(`${API_BASE_URL}/auth/login`, {
        email,
        password
      });

      const { token: newToken, user: userData } = response.data.data;

      localStorage.setItem('token', newToken);
      setToken(newToken);
      setUser(userData);
      axios.defaults.headers.common['Authorization'] = `Bearer ${newToken}`;

      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Login failed'
      };
    }
  };

  const signup = async (userData) => {
    try {
      const response = await axios.post(`${API_BASE_URL}/auth/register`, userData);
      return { success: true };
    } catch (error) {
      return {
        success: false,
        message: error.response?.data?.message || 'Signup failed'
      };
    }
  };

  const logout = () => {
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    delete axios.defaults.headers.common['Authorization'];
  };

  return (
    <AuthContext.Provider value={{ user, login, signup, logout, isAuthenticated: !!user, isLoading }}>
      {children}
    </AuthContext.Provider>
  );
}

// Protected Route Component
function ProtectedRoute({ children }) {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="bg-dark text-light min-vh-100 d-flex align-items-center justify-content-center">
        <div className="text-center">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="mt-2">Loading...</p>
        </div>
      </div>
    );
  }

  return isAuthenticated ? children : <Navigate to="/login" />;
}


export default function App() {
  return (
    <AuthProvider>
      <SocketProvider>
        <ThemeProvider theme={darkTheme}>
          <CssBaseline />
          <Router>
            <Routes>
              <Route path='/' element={<HomePageLayout />}>
                <Route index element={<HomePage/>}/>
                <Route path='bid'>
                  <Route index element={<Market/>}/>
                  <Route path={'event/:id'} element={
                    <ProtectedRoute>
                    <TradingPage />
                  </ProtectedRoute>
                  }/>
                </Route>
                <Route path={'simulator'} element={<SimulatorPageLayout/>}/>
              </Route>

              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path='/*' element={<h1>Page Not found , 4O4 status code</h1>} />
            </Routes>
          </Router>
        </ThemeProvider>
      </SocketProvider>
    </AuthProvider>
  );
}



