// Test the BUY-only trading system
import fetch from 'node-fetch';

const BASE_URL = 'http://localhost:5000/api';

// Test user credentials (from dummy data)
const testUser = {
  email: 'test@example.com',
  password: 'password123'
};

let authToken = '';

async function makeRequest(endpoint, method = 'GET', body = null) {
  const headers = {
    'Content-Type': 'application/json',
  };
  
  if (authToken) {
    headers['Authorization'] = `Bearer ${authToken}`;
  }
  
  const config = {
    method,
    headers,
  };
  
  if (body) {
    config.body = JSON.stringify(body);
  }
  
  const response = await fetch(`${BASE_URL}${endpoint}`, config);
  return await response.json();
}

async function testBuyOnlySystem() {
  try {
    console.log('🧪 Testing BUY-Only Trading System');
    console.log('=====================================\n');
    
    // 1. Login to get auth token
    console.log('1. Logging in...');
    const loginResponse = await makeRequest('/auth/login', 'POST', {
      email: testUser.email,
      password: testUser.password
    });
    
    if (!loginResponse.success) {
      console.log('❌ Login failed:', loginResponse.message);
      return;
    }
    
    authToken = loginResponse.data.token;
    console.log('✅ Login successful');
    console.log(`👤 User: ${loginResponse.data.user.name}`);
    console.log(`💰 Balance: ₹${loginResponse.data.user.walletBalance}\n`);
    
    // 2. Get active events
    console.log('2. Fetching active events...');
    const eventsResponse = await makeRequest('/events?status=active');
    
    if (!eventsResponse.success || !eventsResponse.data.events.length) {
      console.log('❌ No active events found');
      return;
    }
    
    const event = eventsResponse.data.events[0];
    console.log('✅ Found active event:');
    console.log(`📊 Event: ${event.title}`);
    console.log(`💹 YES: ₹${event.yesPrice} | NO: ₹${event.noPrice}\n`);
    
    // 3. Test BUY order placement (should work)
    console.log('3. Testing BUY order placement...');
    const buyOrderResponse = await makeRequest('/orders', 'POST', {
      eventId: event._id,
      shareType: 'yes',
      price: 6,
      quantity: 10,
      orderType: 'buy' // This should be forced anyway
    });
    
    if (buyOrderResponse.success) {
      console.log('✅ BUY order placed successfully');
      console.log(`📄 Order ID: ${buyOrderResponse.data.order.orderId}`);
      console.log(`📊 ${buyOrderResponse.data.order.shareType.toUpperCase()} @ ₹${buyOrderResponse.data.order.price} x ${buyOrderResponse.data.order.quantity}`);
    } else {
      console.log('❌ BUY order failed:', buyOrderResponse.message);
    }
    
    // 4. Test that SELL is blocked (should fail or be converted to BUY)
    console.log('\n4. Testing SELL order (should be blocked)...');
    const sellOrderResponse = await makeRequest('/orders', 'POST', {
      eventId: event._id,
      shareType: 'no',
      price: 4,
      quantity: 5,
      orderType: 'sell' // This should fail or be converted
    });
    
    if (sellOrderResponse.success) {
      console.log('⚠️  Order was placed but should have been converted to BUY:');
      console.log(`📄 Order ID: ${sellOrderResponse.data.order.orderId}`);
      console.log(`📊 Type: ${sellOrderResponse.data.order.orderType}`);
      console.log(`📊 ${sellOrderResponse.data.order.shareType.toUpperCase()} @ ₹${sellOrderResponse.data.order.price} x ${sellOrderResponse.data.order.quantity}`);
    } else {
      console.log('✅ SELL order correctly blocked:', sellOrderResponse.message);
    }
    
    // 5. Check orders
    console.log('\n5. Checking user orders...');
    const ordersResponse = await makeRequest('/orders');
    
    if (ordersResponse.success) {
      console.log(`✅ Found ${ordersResponse.data.orders.length} orders`);
      ordersResponse.data.orders.forEach(order => {
        console.log(`📄 ${order.orderId}: ${order.orderType.toUpperCase()} ${order.shareType.toUpperCase()} @ ₹${order.price} x ${order.quantity} - ${order.status}`);
      });
    }
    
    console.log('\n🎉 Test completed!');
    
  } catch (error) {
    console.error('❌ Test error:', error);
  }
}

// Run the test
testBuyOnlySystem();
