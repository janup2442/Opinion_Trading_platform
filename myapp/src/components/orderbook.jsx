import React, { useState, useEffect } from 'react';
import axios from 'axios';
import Divider from '@mui/material/Divider';

const API_BASE_URL = 'http://localhost:5000/api';

const OrderBook = ({ eventId, refreshTrigger }) => {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchOrders = async () => {
    if (!eventId) return;

    try {
      setLoading(true);
      const token = localStorage.getItem('token');
      const response = await axios.get(`${API_BASE_URL}/orders?eventId=${eventId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      setOrders(response.data.orders || []);
      setError(null);
    } catch (err) {
      setError('Failed to fetch orders');
      console.error('Error fetching orders:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, [eventId, refreshTrigger]);

  if (loading) return <div className="text-center">Loading orderbook...</div>;
  if (error) return <div className="alert alert-danger">{error}</div>;

  // Separate pending orders by type
  const pendingYesOrders = orders.filter(order =>
    order.shareType === 'yes' &&
    (order.status === 'pending' || order.status === 'partially_filled') &&
    order.remainingQuantity > 0
  );

  const pendingNoOrders = orders.filter(order =>
    order.shareType === 'no' &&
    (order.status === 'pending' || order.status === 'partially_filled') &&
    order.remainingQuantity > 0
  );

  // Create matching opportunities
  const yesOpportunities = pendingNoOrders.map(noOrder => ({
    price: (10 - noOrder.price).toFixed(1),
    quantity: noOrder.remainingQuantity,
    matchWith: `vs NO@₹${noOrder.price}`
  }));

  const noOpportunities = pendingYesOrders.map(yesOrder => ({
    price: (10 - yesOrder.price).toFixed(1),
    quantity: yesOrder.remainingQuantity,
    matchWith: `vs YES@₹${yesOrder.price}`
  }));

  return (
    <div className="">
      <div className="">
        <p className='fw-semibold fs-6'>Order Book</p>
      </div>
      <Divider/>
      <div className="mt-2">
        <div className="row">
          {/* YES Column */}
          <div className="col">
            <p className="p-2 rounded-3 text-light bg-success mb-3">
              Place YES order at this price to make a match
            </p>
            {yesOpportunities.length === 0 ? (
              <p className="text">No opportunities available</p>
            ) : (
              <div className="">
                <table className="w-100">
                  <thead>
                    <tr>
                      <th>Price</th>
                      <th>Available Quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {yesOpportunities.map((opp, index) => (
                      <tr key={index} className='fw-semibold'>
                        <td className="text-success">₹{opp.price}</td>
                        <td className='text-center'>
                          <span className="">{opp.quantity}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* No column */}
          <div className="col">
            <p className="p-2 rounded-3 text-light bg-danger mb-3">
              Place NO order at this price to make a match
            </p>
            {noOpportunities.length === 0 ? (
              <p className="text">No opportunities available</p>
            ) : (
              <div className="table-responsive">
                <table className="">
                  <thead>
                    <tr>
                      <th>Price</th>
                      <th>Available Quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {noOpportunities.map((opp, index) => (
                      <tr key={index}>
                        <td className="text-danger fw-semibold">₹{opp.price}</td>
                        <td className='text-center'>
                          <span className="fw-semibold">{opp.quantity}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default OrderBook;