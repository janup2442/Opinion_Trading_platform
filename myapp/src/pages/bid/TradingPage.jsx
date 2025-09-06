import React, { useState, useEffect } from 'react';
import axios from 'axios';
import OrderBook from '../../components/OrderBook';
import { useAuth, useSocket } from '../../App.jsx';
import AddCircleOutlineIcon from '@mui/icons-material/AddCircleOutline';
import BarChartIcon from '@mui/icons-material/BarChart';
import MonitorHeartIcon from '@mui/icons-material/MonitorHeart';
import ImportContactsIcon from '@mui/icons-material/ImportContacts';
import HistoryIcon from '@mui/icons-material/History';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import WifiIcon from '@mui/icons-material/Wifi';
import ReorderIcon from '@mui/icons-material/Reorder';
import WifiOffIcon from '@mui/icons-material/WifiOff';
// API Base URL
const API_BASE_URL = 'http://localhost:5000/api';

// Trading Component
function TradingPageLayout() {
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [orderData, setOrderData] = useState({
    shareType: 'yes',
    price: 5,
    quantity: 1
  });
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [refreshTrigger, setRefreshTrigger] = useState(0);


  const { user, logout } = useAuth();
  const { socket, connected, joinEvent, leaveEvent } = useSocket();

  const token = localStorage.getItem('token');

  useEffect(() => {
    fetchEvents();
    fetchOrders();
  }, []);

  // WebSocket event listeners
  useEffect(() => {
    if (socket && connected) {
      console.log('🎧 Setting up WebSocket listeners');

      // Listen for real-time updates
      socket.on('price_update', (data) => {
        console.log('📈 *** PRICE UPDATE RECEIVED ***:', data);
        setEvents(prevEvents =>
          prevEvents.map(event =>
            event._id === data.eventId
              ? { ...event, yesPrice: data.yesPrice, noPrice: data.noPrice }
              : event
          )
        );

        // Update selected event if it matches
        if (selectedEvent && selectedEvent._id === data.eventId) {
          setSelectedEvent(prev => ({ ...prev, yesPrice: data.yesPrice, noPrice: data.noPrice }));
        }

        // Trigger OrderBook refresh
        setRefreshTrigger(prev => prev + 1);
        setMessage(`📈 Prices updated: YES ₹${data.yesPrice}, NO ₹${data.noPrice}`);
      });

      socket.on('order_matched', (data) => {
        console.log('🎯 *** ORDER MATCHED RECEIVED ***:', data);
        setMessage(`🎯 Trade executed! ${data.matchedQuantity} shares matched for event ${data.eventId}`);
        fetchOrders(); // Refresh user's orders
        setRefreshTrigger(prev => prev + 1); // Refresh OrderBook
      });

      socket.on('new_trade', (data) => {
        console.log('💰 *** NEW TRADE RECEIVED ***:', data);
        // Could show trade notifications here
      });

      socket.on('new_order', (data) => {
        console.log('📝 *** NEW ORDER RECEIVED ***:', data);
        setRefreshTrigger(prev => prev + 1); // Refresh OrderBook
      });

      socket.on('order_status_update', (data) => {
        console.log('📊 Order status update received:', data);
        console.log('📊 Current user ID:', user?._id);
        console.log('📊 Updated orders:', data.orders);

        if (data.test) {
          console.log('🧪 TEST: This is a test order status update from order placement');
          setMessage('🧪 TEST: WebSocket order status update working!');
          return;
        }

        // Update user's orders in real-time
        setOrders(prevOrders => {
          console.log('📊 Previous orders:', prevOrders.map(o => `${o.orderId}:${o.status}`));
          const newOrders = prevOrders.map(order => {
            const updatedOrder = data.orders.find(u => u.orderId === order.orderId);
            if (updatedOrder) {
              console.log(`🔄 Updating order ${order.orderId}: ${order.status} → ${updatedOrder.status}`);
              return {
                ...order,
                status: updatedOrder.status,
                remainingQuantity: updatedOrder.remainingQuantity,
                filledQuantity: updatedOrder.filledQuantity
              };
            }
            return order;
          });
          console.log('📊 New orders:', newOrders.map(o => `${o.orderId}:${o.status}`));
          return newOrders;
        });

        // Show notification for user's own orders
        const userOrderUpdate = data.orders.find(o => o.userId === user?._id);
        if (userOrderUpdate) {
          console.log('📊 Found update for current user:', userOrderUpdate);
          setMessage(`📊 Your order ${userOrderUpdate.orderId} status: ${userOrderUpdate.status}`);
        } else {
          console.log('📊 No updates for current user');
        }
      });

      return () => {
        console.log('🧹 Cleaning up WebSocket listeners');
        socket.off('price_update');
        socket.off('order_matched');
        socket.off('new_trade');
        socket.off('new_order');
        socket.off('order_status_update');
      };
    } else {
      console.log('❌ Socket not ready:', { socket: !!socket, connected });
    }
  }, [socket, connected, selectedEvent]);

  // Join/leave event rooms when selectedEvent changes
  useEffect(() => {
    if (selectedEvent && socket && connected) {
      console.log('🏠 Joining event room:', selectedEvent._id);
      joinEvent(selectedEvent._id);

      return () => {
        console.log('🚪 Leaving event room:', selectedEvent._id);
        leaveEvent(selectedEvent._id);
      };
    } else {
      console.log('❌ Cannot join event room:', {
        selectedEvent: !!selectedEvent,
        socket: !!socket,
        connected
      });
    }
  }, [selectedEvent, socket, connected, joinEvent, leaveEvent]);

  const fetchEvents = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/events`);
      setEvents(response.data.events || []);
    } catch (error) {
      console.error('Failed to fetch events:', error);
    }
  };

  const fetchOrders = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/orders`);
      setOrders(response.data.orders || []);
    } catch (error) {
      console.error('Failed to fetch orders:', error);
    }
  };

  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!selectedEvent) return;

    setLoading(true);
    setMessage('');

    try {
      const response = await axios.post(`${API_BASE_URL}/orders`, {
        eventId: selectedEvent._id,
        shareType: orderData.shareType,
        price: parseFloat(orderData.price),
        quantity: parseInt(orderData.quantity)
      });

      setMessage(`✅ Order placed successfully! Order ID: ${response.data.data?.order?.orderId}`);
      fetchOrders();
      setRefreshTrigger(prev => prev + 1);
      setOrderData({ shareType: 'yes', price: 5, quantity: 1 });
    } catch (error) {
      setMessage(`❌ Error: ${error.response?.data?.message || 'Order failed'}`);
    }

    setLoading(false);
  };

  return (
    <div className="bg-dark text-light min-vh-100">
      <div className="container py-4">
        {/* Header */}
        <div className="row mb-4">
          <div className="col">
            <div className="d-flex justify-content-between align-items-center">
              <div>
                <h2 className="text-light mb-0">💰 Opinion Trading</h2>
                <small className={`text-${connected ? 'success' : 'danger'}`}>
                  {connected ? '🟢 Live Updates Active' : '🔴 Live Updates Disconnected'}
                </small>
              </div>
              <div>
                <span className="me-3 text-light">
                  Welcome <span className="text-warning fw-bold">{user?.firstName}</span>!
                  Balance: <span className="text-success fw-bold">₹{user?.walletBalance}</span>
                </span>
                <button className="btn btn-outline-light" onClick={logout}>
                  🚪 Logout
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Order Book */}
        <div className="row mb-4">
          <div className="col-12">
            <OrderBook
              eventId={selectedEvent?._id}
              refreshTrigger={refreshTrigger}
            />
          </div>
        </div>

        <div className="row">
          {/* Events List */}
          <div className="col-md-6">
            <div className="card bg-dark border-secondary">
              <div className="card-header bg-secondary text-light">
                <h5 className="mb-0">🎯 Available Events</h5>
              </div>
              <div className="card-body">
                {events.map((event) => (
                  <div
                    key={event._id}
                    className={`card mb-2 border-secondary ${selectedEvent?._id === event._id ? 'border-primary bg-primary bg-opacity-10' : 'bg-dark'}`}
                    style={{ cursor: 'pointer' }}
                    onClick={() => setSelectedEvent(event)}
                  >
                    <div className="card-body p-3">
                      <h6 className="card-title text-light">{event.title}</h6>
                      <div className="row text-center">
                        <div className="col">
                          <small className="text-muted">YES</small><br />
                          <strong className="text-success">₹{event.yesPrice}</strong>
                        </div>
                        <div className="col">
                          <small className="text-muted">NO</small><br />
                          <strong className="text-danger">₹{event.noPrice}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Order Placement */}
          <div className="col-md-6">
            <div className="card bg-dark border-secondary">
              <div className="card-header bg-secondary text-light">
                <h5 className="mb-0">📝 Place Order</h5>
              </div>
              <div className="card-body">
                {selectedEvent ? (
                  <>
                    <h6 className="text-light">{selectedEvent.title}</h6>

                    {message && (
                      <div className={`alert ${message.includes('Error') || message.includes('❌') ? 'alert-danger' : 'alert-success'}`}>
                        {message}
                      </div>
                    )}

                    <form onSubmit={handlePlaceOrder}>
                      <div className="mb-3">
                        <label className="form-label text-light">Opinion</label>
                        <select
                          className="form-select bg-dark text-light border-secondary"
                          value={orderData.shareType}
                          onChange={(e) => setOrderData({ ...orderData, shareType: e.target.value })}
                        >
                          <option value="yes">YES</option>
                          <option value="no">NO</option>
                        </select>
                      </div>

                      <div className="mb-3">
                        <label className="form-label text-light">Price (₹)</label>
                        <input
                          type="number"
                          className="form-control bg-dark text-light border-secondary"
                          value={orderData.price}
                          onChange={(e) => setOrderData({ ...orderData, price: e.target.value })}
                          min="0.5"
                          max="9.5"
                          step="0.5"
                          required
                        />
                      </div>

                      <div className="mb-3">
                        <label className="form-label text-light">Quantity</label>
                        <input
                          type="number"
                          className="form-control bg-dark text-light border-secondary"
                          value={orderData.quantity}
                          onChange={(e) => setOrderData({ ...orderData, quantity: e.target.value })}
                          min="1"
                          required
                        />
                      </div>

                      <div className="mb-3">
                        <strong className="text-warning">💰 Total Amount: ₹{(orderData.price * orderData.quantity).toFixed(2)}</strong>
                      </div>

                      <button
                        type="submit"
                        className="btn btn-primary w-100"
                        disabled={loading}
                      >
                        {loading ? '⏳ Placing Order...' : '🛒 BUY Shares'}
                      </button>
                    </form>
                  </>
                ) : (
                  <p className="text-muted">Select an event to place an order</p>
                )}
              </div>
            </div>

            {/* Recent Orders */}
            <div className="card mt-3 bg-dark border-secondary">
              <div className="card-header bg-secondary text-light">
                <h6 className="mb-0">📋 Your Recent Orders</h6>
              </div>
              <div className="card-body">
                {orders.length > 0 ? (
                  orders.slice(0, 5).map((order) => (
                    <div key={order.orderId} className="border-bottom border-secondary pb-2 mb-2">
                      <small className="text-light">
                        <strong className={order.shareType === 'yes' ? 'text-success' : 'text-danger'}>
                          {order.shareType.toUpperCase()}
                        </strong> @ ₹{order.price} x {order.quantity}
                        <br />
                        Status: <span className={`badge bg-${order.status === 'filled' ? 'success' : order.status === 'pending' ? 'warning' : 'info'}`}>
                          {order.status === 'filled' ? 'executed' : order.status}
                        </span>
                      </small>
                    </div>
                  ))
                ) : (
                  <p className="text-muted small">No orders yet</p>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import BoxContainer from '../../components/box_container.jsx';
import { useParams } from 'react-router';
import Divider from '@mui/material/Divider';
import ButtonDark from '../../components/button.jsx';



function TradingPage() {
  const { id } = useParams();
  useEffect(() => {
    fetchEvents();
  }, [])
  const [events, setEvents] = useState({});
  const [selectedEvent, setSelectedEvent] = useState(events);
  const [orderData, setOrderData] = useState({
    shareType: 'yes',
    price: 5,
    quantity: 1
  });
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [quantity, setQuantity] = useState(1)
  const [selectedButton, setButton] = useState(1)
  const [allOrders, setAllOrders] = useState([])
  const { user, logout } = useAuth();
  const { socket, connected, joinEvent, leaveEvent } = useSocket();

  const token = localStorage.getItem('token');

  useEffect(() => {
    fetchOrders();
    fetchAllOrders();
  }, []);

  // WebSocket event listeners
  useEffect(() => {
    if (socket && connected) {
      console.log('🎧 Setting up WebSocket listeners');

      // Listen for real-time updates
      socket.on('price_update', (data) => {
        console.log('📈 *** PRICE UPDATE RECEIVED ***:', data);
        setEvents(prevEvents =>
          prevEvents.map(event =>
            event._id === data.eventId
              ? { ...event, yesPrice: data.yesPrice, noPrice: data.noPrice }
              : event
          )
        );

        // Update selected event if it matches
        if (selectedEvent && selectedEvent._id === data.eventId) {
          setSelectedEvent(prev => ({ ...prev, yesPrice: data.yesPrice, noPrice: data.noPrice }));
        }

        // Trigger OrderBook refresh
        setRefreshTrigger(prev => prev + 1);
        setMessage(`📈 Prices updated: YES ₹${data.yesPrice}, NO ₹${data.noPrice}`);
      });

      socket.on('order_matched', (data) => {
        console.log('🎯 *** ORDER MATCHED RECEIVED ***:', data);
        setMessage(`🎯 Trade executed! ${data.matchedQuantity} shares matched for event ${data.eventId}`);
        fetchOrders(); // Refresh user's orders
        setRefreshTrigger(prev => prev + 1); // Refresh OrderBook
      });

      socket.on('new_trade', (data) => {
        console.log('💰 *** NEW TRADE RECEIVED ***:', data);
        // Could show trade notifications here
      });

      socket.on('new_order', (data) => {
        console.log('📝 *** NEW ORDER RECEIVED ***:', data);
        setRefreshTrigger(prev => prev + 1); // Refresh OrderBook
      });

      socket.on('order_status_update', (data) => {
        console.log('📊 Order status update received:', data);
        console.log('📊 Current user ID:', user?._id);
        console.log('📊 Updated orders:', data.orders);

        if (data.test) {
          console.log('🧪 TEST: This is a test order status update from order placement');
          setMessage('🧪 TEST: WebSocket order status update working!');
          return;
        }

        // Update user's orders in real-time
        setOrders(prevOrders => {
          console.log('📊 Previous orders:', prevOrders.map(o => `${o.orderId}:${o.status}`));
          const newOrders = prevOrders.map(order => {
            const updatedOrder = data.orders.find(u => u.orderId === order.orderId);
            if (updatedOrder) {
              console.log(`🔄 Updating order ${order.orderId}: ${order.status} → ${updatedOrder.status}`);
              return {
                ...order,
                status: updatedOrder.status,
                remainingQuantity: updatedOrder.remainingQuantity,
                filledQuantity: updatedOrder.filledQuantity
              };
            }
            return order;
          });
          console.log('📊 New orders:', newOrders.map(o => `${o.orderId}:${o.status}`));
          return newOrders;
        });

        // Show notification for user's own orders
        const userOrderUpdate = data.orders.find(o => o.userId === user?._id);
        if (userOrderUpdate) {
          console.log('📊 Found update for current user:', userOrderUpdate);
          setMessage(`📊 Your order ${userOrderUpdate.orderId} status: ${userOrderUpdate.status}`);
        } else {
          console.log('📊 No updates for current user');
        }
      });

      return () => {
        console.log('🧹 Cleaning up WebSocket listeners');
        socket.off('price_update');
        socket.off('order_matched');
        socket.off('new_trade');
        socket.off('new_order');
        socket.off('order_status_update');
      };
    } else {
      console.log('❌ Socket not ready:', { socket: !!socket, connected });
    }
  }, [socket, connected, selectedEvent]);

  // Join/leave event rooms when selectedEvent changes
  useEffect(() => {
    if (selectedEvent && socket && connected) {
      console.log('🏠 Joining event room:', selectedEvent._id);
      joinEvent(selectedEvent._id);

      return () => {
        console.log('🚪 Leaving event room:', selectedEvent._id);
        leaveEvent(selectedEvent._id);
      };
    } else {
      console.log('❌ Cannot join event room:', {
        selectedEvent: !!selectedEvent,
        socket: !!socket,
        connected
      });
    }
  }, [selectedEvent, socket, connected, joinEvent, leaveEvent]);

  const fetchEvents = async () => {
    setLoading(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/events/${id}`);
      setEvents(response.data.event || {});
      setLoading(false)
    } catch (error) {
      console.error('Failed to fetch events:', error);
      setLoading(false)
    }
  };

  const fetchOrders = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/orders`);
      setOrders(response.data.orders || []);
    } catch (error) {
      console.error('Failed to fetch orders:', error);
    }
  };



  const fetchAllOrders = async () => {
    try {
      const response = await axios.get(`${API_BASE_URL}/orders/allorders/${id}`);


      const result = (response?.data.orders).sort((a, b) => new Date(b.filledAt) - new Date(a.filledAt))

      setAllOrders(result || []);
    } catch (error) {
      console.error('Failed to fetch orders:', error);
    }
  }

  const [bidAmmount, setBidAmmount] = useState(2)


  const handlePlaceOrder = async (e) => {
    e.preventDefault();
    if (!selectedEvent) return;

    setLoading(true);
    setMessage('');
    try {
      const response = await axios.post(`${API_BASE_URL}/orders`, {
        eventId: id,
        shareType: orderData.shareType,
        price: parseFloat(orderData.price),
        quantity: parseInt(orderData.quantity)
      });

      setMessage(`✅ Order placed successfully! Order ID: ${response.data.data?.order?.orderId}`);
      fetchOrders();
      setRefreshTrigger(prev => prev + 1);
      setOrderData({ shareType: 'yes', price: 5, quantity: 1 });
      fetchAllOrders();
    } catch (error) {
      setMessage(`❌ Error: ${error.response?.data?.message || 'Order failed'}`);
    }

    setLoading(false);
  };


  const handleNoClick = () => {
    if (selectedButton == 1) {
      setButton(-1);
    }
    setOrderData({ ...orderData, shareType: 'no', price: (events.noPrice) })
  }
  const handleYesClick = () => {
    if (selectedButton == -1) {
      setButton(1);
      setOrderData({ ...orderData, shareType: 'yes', price: (events.yesPrice) })
    }
  }
  return (
    <>
      <div className='container'>

        <div className='row row-cols-1 row-cols-md-2'>
          {/* Column 1 for trading page */}
          <div className='col'>
            <div className='vstack gap-3 p-1'>
              <div>
                <BoxContainer  customStyle={'p-4 rounded-4'}>
                  <div>
                    {/* header */}
                    <div className='mb-3'>
                      <div className={`badge ${connected ? 'text-light border bg-success' : 'text-light bg-danger'}`}>
                        <div className='d-flex align-items-center gap-2'>
                          <div>
                            {
                              connected ? <WifiIcon /> : <WifiOffIcon/>
                            }
                          </div>
                          <div>
                            {
                              connected ? "Live" : "Offline"
                            }
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className='row row-cols-1 row-cols-md-2'>
                      <div className='col'>
                        <h2>{events?.title}</h2>
                      </div>
                      <div className='col'>
                        <BoxContainer customStyle={"d-flex flex-column align-items-center justify-content-center mt-auto p-3 rounded-4"}>
                          Hi,
                          {user?.firstName} <br />
                          <h4 className='m-0 p-0'>{user?.walletBalance}</h4>is your remaining balance.
                        </BoxContainer>
                      </div>
                    </div>
                  </div>
                </BoxContainer>
              </div>

              {/* order book */}
              <div>
                <BoxContainer customStyle={'p-4 rounded-4'}>
                  <OrderBook
                    eventId={events?._id}
                    refreshTrigger={refreshTrigger}
                  />
                </BoxContainer>
              </div>

              {/* recent orders */}
              <div>
                <BoxContainer customStyle={'p-4 rounded-4'}>
                  <div className='d-flex gap-2'>
                    <HistoryIcon />
                    <strong>Your Recent Orders</strong>
                  </div>
                  <Divider className='my-2' />
                  <div className=''>
                    <table className='w-100'>
                      <thead>
                        <tr>
                          <th>Option</th>
                          <th>Price</th>
                          <th>Quantity</th>
                          <th>Total</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <Divider className='my-2' />
                      <tbody>
                        {
                          orders.length > 0 ? (
                            orders.slice(0, 10).map((order) =>
                            (
                              <tr className='' key={order.orderId}>
                                <td className={`badge ${order.shareType == 'yes' ? 'bg-success' : 'bg-danger'}`} style={{ fontSize: "0.7rem" }}>{order.shareType.toUpperCase()}</td>
                                <td>&#8377; {order.price}</td>
                                <td>{order.quantity}</td>
                                <td>&#8377; {order.price * order.quantity}</td>
                                <td><span className={`badge bg-${order.status === 'filled' ? 'success' : order.status === 'pending' ? 'warning' : 'info'}`}>
                                  {order.status === 'filled' ? 'executed' : order.status}
                                </span></td>
                              </tr>
                            )
                            )
                          ) : (<p>No orders yet</p>)
                        }
                      </tbody>
                    </table>
                  </div>
                </BoxContainer>
              </div>
            </div>
          </div>

          {/* column 2 for trading page */}
          <div className='col'>
            <div className='vstack gap-3 p-1'>
              <div>
                <BoxContainer customStyle={'p-4 rounded-4'}>
                  <div className='vstack gap-3 px-2 py-1'>
                    <div className='d-flex flex-column align-items-center justify-centent-center'>
                      <div className='d-flex gap-2'>
                        <AddCircleOutlineIcon />
                        <div className='fw-semibold'>Place Your Bid</div>
                      </div>
                      <div className='text-secondary'>Choose your and stake amount</div>

                    </div>
                    {/* shareType selector */}
                    <div className='row gap-2'>
                      <button className={`col btn ${selectedButton == 1 ? 'btn-success' : null} text-light border-success`} onClick={handleYesClick}>
                        <p className='fw-semibold m-0'>YES</p>
                        <div>Rs. {Number(events.yesPrice).toFixed(1)}</div>
                      </button>
                      <button className={`col btn ${selectedButton == -1 ? 'btn-danger' : null} text-light border-danger`} onClick={handleNoClick}>
                        <p className='fw-semibold m-0'>NO</p>
                        <div>Rs. {Number(events.noPrice).toFixed(1)}</div>
                      </button>

                    </div>
                    {/* Price selector */}
                    <div className='d-flex justify-content-between align-items-center'>
                      <div>Price</div>
                      <div className='d-flex gap-2'>
                        <ButtonDark text={"-"} customStyle={`fs-5`} callback={() => orderData.price > 0.5 ? setOrderData({ ...orderData, price: (orderData.price - 0.5) }) : setOrderData({ ...orderData, price: (orderData.price) })} />
                        <div className='d-flex  border border-0 rounded-3 align-items-center fw-semibold px-4 py-1 bg-dark'>{(orderData.price).toFixed(2)}</div>
                        <ButtonDark text={'+'} customStyle={`fs-5`} callback={() => bidAmmount < 9.5 ? setOrderData({ ...orderData, price: (orderData.price + 0.5) }) : setOrderData({ ...orderData, price: (orderData.price) })} />
                      </div>
                    </div>

                    {/* Quantity selector */}
                    <div className='d-flex justify-content-between align-items-center'>
                      <div>Quantity</div>
                      <div className='d-flex gap-2'>
                        <ButtonDark text={"-"} customStyle={`fs-5`} callback={() => (quantity) > 1 ? setOrderData({ ...orderData, quantity: (orderData.quantity - 1) }) : setOrderData({ ...orderData, quantity: 1 })} />
                        <div className='d-flex  border border-0 rounded-3 align-items-center fw-semibold px-4 py-1 bg-dark'>{orderData.quantity}</div>
                        <ButtonDark text={'+'} customStyle={`fs-5`} callback={() => (bidAmmount * orderData.quantity) < user.walletBalance ? setOrderData({ ...orderData, quantity: (orderData.quantity + 1) }) : setOrderData({ ...orderData, quantity: 1 })} />
                      </div>
                    </div>
                    <Divider className='my-2 border' />
                    <div className='bg-dark px-3 py-2 border border-0 rounded-3'>
                      <div className='d-flex'>
                        <span>You Pay:</span>
                        <span className='ms-auto fw-semibold'>Rs {(orderData.price * orderData.quantity).toFixed(2)}</span>
                      </div>
                      <div className='d-flex justify-content-between'>
                        <span>You Get (after 10% fee):</span>
                        <span className='fw-semibold text-success'>Rs {(10 * orderData.quantity - ((10 - orderData.price) * orderData.quantity) * 0.1).toFixed(2)}</span>
                      </div>
                    </div>
                    <div>
                      <button className='btn bg-light fw-semibold w-100 fs-6' onClick={handlePlaceOrder} disabled={loading}>Place Order @ Rs. {(orderData.price * orderData.quantity).toFixed(2)}</button>
                    </div>
                  </div>
                </BoxContainer>
              </div>
              <div>
                <BoxContainer customStyle={'p-4 rounded-4'}>
                  <div className='d-flex gap-2 align-items-center mb-3'>
                    <BarChartIcon />
                    <strong>Quick Stats</strong>
                  </div>
                  <div className='vstack gap-1' >
                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>Market ID</span>
                      <span className='bg-dark px-2 py-1 rounded-3'>{events._id}</span>
                    </div>

                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>Yes Price</span>
                      <span className='px-1 rounded-3 text-light border border-success bg-success'>Rs {Number(events.yesPrice).toFixed(2)}</span>
                    </div>
                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>No Price</span>
                      <span className='px-1 rounded-3 text-light border border-danger bg-danger'>Rs.{Number(events.noPrice).toFixed(2)}</span>
                    </div>
                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>Market ID</span>
                      <span className='bg-dark px-2 py-1 rounded-3'>{"28/08/2025"}</span>
                    </div>
                  </div>
                </BoxContainer>
              </div>
              <div>
                <BoxContainer customStyle={'p-4 rounded-4'}>
                  <div className='d-flex gap-2 align-items-center mb-3'>
                    <BarChartIcon />
                    <strong>Platform Stats</strong>
                  </div>
                  <div className='vstack gap-2' >
                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>Money Collected</span>
                      <span className='px-1 rounded-3 text-light border border-info'>Rs {(10).toFixed(2)}</span>
                    </div>

                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>Max Liability</span>
                      <span className='px-1 rounded-3 text-light border border-danger '>Rs {Number(10).toFixed(2)}</span>
                    </div>
                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>Platfrom Profit</span>
                      <span className='px-1 rounded-3 text-light border border-success'>Rs.{Number(0).toFixed(2)}</span>
                    </div>
                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>Status</span>
                      <span className='bg-dark px-2 py-1 rounded-3'>{'Risk'}</span>
                    </div>
                  </div>
                </BoxContainer>
              </div>
              <div>
                <BoxContainer customStyle={'p-4 rounded-4'}>
                  <div className='d-flex gap-2 align-items-center mb-3'>
                    <BarChartIcon />
                    <strong>Recent Activity</strong>
                  </div>
                  <div className='vstack gap-2' >
                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>Marlet Created</span>
                      <span className='bg-dark px-2 py-1 rounded-3'>{"TOD"}</span>
                    </div>

                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>Last updated</span>
                      <span className='bg-dark px-2 py-1 rounded-3'> {"TOD"}</span>
                    </div>
                    <div className='d-flex justify-content-between align-items-center p-1'>
                      <span>Current Volume</span>
                      <span className='bg-dark px-2 py-1 rounded-3'>{"TOD"}</span>
                    </div>
                  </div>
                </BoxContainer>
              </div>
            </div>
          </div>
        </div>

        {/* Live roders */}
        <div className='mt-4'>
          <BoxContainer customStyle={'p-4 rounded-4'}>
            <div className='d-flex gap-2'>
              <MonitorHeartIcon />
              <strong>Live Orders</strong>
            </div>
            <Divider className='m-3' />
            <div>
              <BoxContainer customStyle={'rounded-3'}>
                <div className='vstack gap-2 px-2 py-3'>

                  {
                    allOrders?.length > 0 ? allOrders.slice(0, 5).map((item) => (
                      <div className='d-flex justify-content-between bg-dark rounded-3 px-2 py-2'>
                        <span>{item.userId.fullName}</span>
                        <span className={`badge ${item.shareType == 'yes' ? 'bg-success' : 'bg-danger'}`}>{item.shareType == 'yes' ? "YES" : "NO"}</span>
                        <span>{(item.price).toFixed(2)}</span>
                      </div>
                    )) : "No Orders Yet"
                  }
                </div>
              </BoxContainer>
            </div>
          </BoxContainer>
        </div>
      </div>
    </>
  )
}

export default TradingPage;
