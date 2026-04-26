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
const TU_WALLET_USDT = process.env.TU_WALLET_USDT;

// ==================== HEALTH CHECK ====================
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ==================== TEST BINANCE CONNECTION ====================
app.get('/api/test-binance', async (req, res) => {
  try {
    const timestamp = Date.now();
    const params = { timestamp: timestamp, recvWindow: 60000 };
    const queryString = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('&');
    const signature = crypto.createHmac('sha512', SECRET_KEY).update(queryString).digest('hex');
    
    const response = await axios.get(
      `${BASE_URL}/sapi/v1/account?${queryString}&signature=${signature}`,
      { headers: { 'X-MBX-APIKEY': API_KEY } }
    );
    
    res.json({ success: true, message: 'Conexión Binance exitosa' });
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
    res.status(500).json({ success: false, error: error.response?.data || error.message });
  }
});

// ==================== CREAR ORDEN DE DEPÓSITO ====================
app.post('/api/binance/deposit', async (req, res) => {
  try {
    const { userId } = req.body;
    
    if (!userId) {
      return res.status(400).json({ success: false, error: 'userId requerido' });
    }
    
    res.json({
      success: true,
      walletAddress: TU_WALLET_USDT,
      network: 'TRC20',
      memo: `CLUB-${userId}`,
      minAmount: 1,
      instructions: 'Envía USDT a esta wallet incluyendo el MEMO exacto'
    });
    
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==================== VERIFICAR PAGOS ====================
app.post('/api/binance/check-payment', async (req, res) => {
  try {
    const { userId, desde } = req.body;
    const desdeTimestamp = desde || Date.now() - 3600000;
    
    const params = {
      timestamp: Date.now(),
      recvWindow: 60000,
      coin: 'USDT',
      status: 1,
      startTime: desdeTimestamp
    };
    
    const queryString = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('&');
    const signature = crypto.createHmac('sha512', SECRET_KEY).update(queryString).digest('hex');
    
    const response = await axios.get(
      `${BASE_URL}/sapi/v1/capital/deposit/hisrec?${queryString}&signature=${signature}`,
      { headers: { 'X-MBX-APIKEY': API_KEY } }
    );
    
    const memoEsperado = `CLUB-${userId}`;
    const pagos = response.data.filter(tx => tx.memo === memoEsperado && tx.status === 1);
    
    let totalAmount = 0;
    for (const pago of pagos) {
      totalAmount += parseFloat(pago.amount);
    }
    
    res.json({
      success: true,
      payments: pagos.map(p => ({
        amount: parseFloat(p.amount),
        txId: p.txId,
        insertTime: p.insertTime,
        status: 'completed'
      })),
      totalAmount: totalAmount
    });
    
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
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
    
    if (amount < 1) {
      return res.status(400).json({ success: false, error: 'Monto mínimo: $1 USDT' });
    }
    if (amount > 10) {
      return res.status(400).json({ success: false, error: 'Monto máximo temporal: $10 USDT' });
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
    
    const queryString = Object.keys(params).sort().map(key => `${key}=${params[key]}`).join('&');
    const signature = crypto.createHmac('sha512', SECRET_KEY).update(queryString).digest('hex');
    
    const response = await axios.post(
      `${BASE_URL}/sapi/v1/capital/withdraw/apply?${queryString}&signature=${signature}`,
      {},
      { headers: { 'X-MBX-APIKEY': API_KEY } }
    );
    
    res.json({
      success: true,
      withdrawId: response.data.id,
      amountSent: amountToSend,
      commission: commission,
      message: `Retiro exitoso. Recibirás ${amountToSend} USDT`
    });
    
  } catch (error) {
    console.error('Error:', error.response?.data || error.message);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ==================== GUARDAR WALLET DEL USUARIO ====================
app.post('/api/binance/save-wallet', async (req, res) => {
  try {
    const { userId, walletAddress } = req.body;
    // Guardar en Firebase (implementar después)
    res.json({ success: true, message: 'Wallet guardada' });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, '0.0.0.0', () => {
  console.log(`✅ Binance backend running on port ${PORT}`);
  console.log(`📍 Health: http://localhost:${PORT}/health`);
  console.log(`📍 Test: http://localhost:${PORT}/api/test-binance`);
});