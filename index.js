const express = require('express');
const crypto = require('crypto');
const axios = require('axios');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(express.json());
app.use(cors());

// Configuración
const API_KEY = process.env.BINANCE_API_KEY;
const SECRET_KEY = process.env.BINANCE_SECRET_KEY;
const BASE_URL = 'https://api.binance.com';

// Tu wallet USDT para recibir pagos (desde variables de entorno)
const TU_WALLET_USDT = process.env.TU_WALLET_USDT || "TU_WALLET_AQUI";

// ==================== HEALTH CHECK ====================
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ==================== CREAR ORDEN DE DEPÓSITO ====================
app.post('/api/binance/deposit', async (req, res) => {
  try {
    const { userId, amount } = req.body;
    
    if (!userId || !amount || amount <= 0) {
      return res.status(400).json({ success: false, error: 'Parámetros inválidos' });
    }
    
    const timestamp = Date.now();
    const orderId = `DEP_${userId}_${timestamp}`;
    
    // Obtener dirección de depósito de Binance
    const params = {
      timestamp: timestamp,
      recvWindow: 60000,
      coin: 'USDT',
      network: 'TRC20'
    };
    
    const queryString = Object.keys(params)
      .sort()
      .map(key => `${key}=${params[key]}`)
      .join('&');
    
    const signature = crypto
      .createHmac('sha512', SECRET_KEY)
      .update(queryString)
      .digest('hex');
    
    const response = await axios.post(
      `${BASE_URL}/sapi/v1/capital/deposit/address?${queryString}&signature=${signature}`,
      {},
      { headers: { 'X-MBX-APIKEY': API_KEY } }
    );
    
    res.json({
      success: true,
      orderId: orderId,
      walletAddress: response.data.address,
      amount: amount,
      currency: 'USDT'
    });
    
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==================== VERIFICAR PAGO ====================
app.get('/api/binance/check-payment/:orderId', async (req, res) => {
  try {
    const { orderId } = req.params;
    
    const timestamp = Date.now();
    const params = {
      timestamp: timestamp,
      recvWindow: 60000,
      coin: 'USDT',
      status: 1,
      startTime: timestamp - 3600000
    };
    
    const queryString = Object.keys(params)
      .sort()
      .map(key => `${key}=${params[key]}`)
      .join('&');
    
    const signature = crypto
      .createHmac('sha512', SECRET_KEY)
      .update(queryString)
      .digest('hex');
    
    const response = await axios.get(
      `${BASE_URL}/sapi/v1/capital/deposit/hisrec?${queryString}&signature=${signature}`,
      { headers: { 'X-MBX-APIKEY': API_KEY } }
    );
    
    const payment = response.data.find(tx => tx.memo === orderId);
    
    if (payment && payment.status === 1) {
      res.json({ success: true, status: 'paid', amount: parseFloat(payment.amount) });
    } else {
      res.json({ success: true, status: 'pending' });
    }
    
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==================== RETIRAR FONDOS ====================
app.post('/api/binance/withdraw', async (req, res) => {
  try {
    const { userId, amount, walletAddress } = req.body;
    
    if (!userId || !amount || !walletAddress) {
      return res.status(400).json({ success: false, error: 'Parámetros inválidos' });
    }
    
    const commission = amount * 0.20;
    const amountToSend = amount - commission;
    const timestamp = Date.now();
    
    const params = {
      timestamp: timestamp,
      recvWindow: 60000,
      coin: 'USDT',
      address: walletAddress,
      amount: amountToSend,
      network: 'TRC20',
      name: `WITHDRAW_${userId}_${timestamp}`
    };
    
    const queryString = Object.keys(params)
      .sort()
      .map(key => `${key}=${params[key]}`)
      .join('&');
    
    const signature = crypto
      .createHmac('sha512', SECRET_KEY)
      .update(queryString)
      .digest('hex');
    
    const response = await axios.post(
      `${BASE_URL}/sapi/v1/capital/withdraw/apply?${queryString}&signature=${signature}`,
      {},
      { headers: { 'X-MBX-APIKEY': API_KEY } }
    );
    
    res.json({
      success: true,
      withdrawId: response.data.id,
      amountSent: amountToSend,
      commission: commission
    });
    
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==================== INICIAR SERVIDOR ====================
const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Binance backend running on port ${PORT}`);
  console.log(`📍 Health: http://localhost:${PORT}/health`);
});