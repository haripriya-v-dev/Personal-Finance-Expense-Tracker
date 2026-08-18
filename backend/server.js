import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { supabase } from './supabase.js';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

// Health Check Endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running smoothly!' });
});

// Authentication Middleware
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access denied. Token missing' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// Auth Routes
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'All fields (name, email, password) are required' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const { data, error } = await supabase
      .from('users')
      .insert([{ name, email, password_hash: hashedPassword }])
      .select();

    if (error) {
      return res.status(400).json({ error: error.message });
    }

    res.status(201).json({
      message: 'User registered successfully',
      user: { id: data[0].id, name: data[0].name, email: data[0].email }
    });
  } catch (err) {
    console.error('Registration error', err);
    res.status(500).json({ error: 'Server error during registration.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const { data: user, error } = await supabase.from('users').select('*').eq('email', email).single();

    if (error || !user) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(400).json({ error: 'Invalid email or password' });
    }

    const token = jwt.sign({ id: user.id, email: user.email }, process.env.JWT_SECRET, { expiresIn: '1d' });

    res.json({
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      }
    });
  } catch (err) {
    console.error('Login error', err);
    res.status(500).json({ error: 'Server error during login' });
  }
});

// Category Routes
app.get('/api/categories', async (req, res) => {
  const { data, error } = await supabase.from('categories').select('*');

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json(data);
});

app.post('/api/categories', async (req, res) => {
  try {
    const { name, type } = req.body;
    if (!name || !type) {
      return res.status(400).json({ error: 'name and type are required' });
    }
    if (type !== 'income' && type !== 'expense') {
      return res.status(400).json({ error: 'type must be either income or expense' });
    }
    const { data, error } = await supabase.from('categories').insert([{ name: name.trim(), type }]).select();
    if (error) {
      console.error('category creation error:', error);
      return res.status(500).json({ error: error.message });
    }
    return res.status(201).json({
      message: 'category created successfully',
      category: data[0]
    });
  } catch (err) {
    console.error('server error creating category:', err);
    return res.status(500).json({ error: 'server error during category creation' });
  }
});

// Transaction Routes
app.post('/api/transactions', authenticateToken, async (req, res) => {
  try {
    const { category_id, amount, transaction_date, notes } = req.body;

    if (!category_id || isNaN(category_id)) {
      return res.status(400).json({ error: 'A valid category_id is required' });
    }
    if (!amount || isNaN(amount) || Number(amount) <= 0) {
      return res.status(400).json({ error: 'Amount must be a positive value' });
    }

    const newTransaction = {
      user_id: req.user.id,
      category_id: Number(category_id),
      amount: Number(amount),
      transaction_date: transaction_date || new Date().toISOString().split('T')[0],
      notes: notes ? String(notes).trim() : null
    };

    const { data, error } = await supabase.from('transactions').insert([newTransaction]).select();

    if (error) {
      console.error('Supabase DB insertion error:', error);
      return res.status(500).json({ error: 'Database error during transaction creation' });
    }

    return res.status(201).json({
      message: 'Transaction recorded successfully',
      transaction: data[0]
    });
  } catch (err) {
    console.error('Data ingestion error:', err);
    return res.status(500).json({ error: 'Internal server error during data ingestion' });
  }
});

app.get('/api/transactions', authenticateToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('transactions')
      .select('id,amount,transaction_date,notes,created_at,categories(id,name,type)')
      .eq('user_id', req.user.id)
      .order('transaction_date', { ascending: false });

    if (error) {
      console.error('Error fetching transaction', error);
      return res.status(500).json({ error: 'Database error fetching transaction' });
    }
    res.json({
      Count: data.length,
      transactions: data
    });
  } catch (err) {
    console.error('server error fetching transactions:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Analytics Routes (with Optional Month/Year Filtering)
app.get('/api/analytics/summary', authenticateToken, async (req, res) => {
  try {
    const { month, year } = req.query;

    let query = supabase
      .from('transactions')
      .select('amount, categories(type)')
      .eq('user_id', req.user.id);

    if (month && year) {
      const formattedMonth = String(month).padStart(2, '0');
      const startDate = `${year}-${formattedMonth}-01`;
      const lastDay = String(new Date(year, Number(month), 0).getDate()).padStart(2, '0');
      const endDate = `${year}-${formattedMonth}-${lastDay}`;

      query = query.gte('transaction_date', startDate).lte('transaction_date', endDate);
    }

    const { data: transactions, error } = await query;

    if (error) {
      console.error('Error fetching summary:', error);
      return res.status(500).json({ error: 'Database error fetching summary' });
    }

    let totalIncome = 0;
    let totalExpense = 0;

    transactions.forEach((tx) => {
      const type = tx.categories?.type;
      const amount = Number(tx.amount) || 0;

      if (type === 'income') {
        totalIncome += amount;
      } else if (type === 'expense') {
        totalExpense += amount;
      }
    });

    const netBalance = totalIncome - totalExpense;

    res.json({
      total_income: totalIncome,
      total_expense: totalExpense,
      net_balance: netBalance
    });
  } catch (err) {
    console.error('Server error while calculating summary:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.get('/api/analytics/category-breakdown', authenticateToken, async (req, res) => {
  try {
    const { month, year } = req.query;

    let query = supabase
      .from('transactions')
      .select('amount, categories(name, type)')
      .eq('user_id', req.user.id);

    if (month && year) {
      const formattedMonth = String(month).padStart(2, '0');
      const startDate = `${year}-${formattedMonth}-01`;
      const lastDay = String(new Date(year, Number(month), 0).getDate()).padStart(2, '0');
      const endDate = `${year}-${formattedMonth}-${lastDay}`;

      query = query.gte('transaction_date', startDate).lte('transaction_date', endDate);
    }

    const { data: transactions, error } = await query;

    if (error) {
      console.error('Error fetching breakdown:', error);
      return res.status(500).json({ error: 'Database error fetching category breakdown' });
    }

    const breakdownMap = {};

    transactions.forEach((tx) => {
      if (tx.categories?.type === 'expense') {
        const categoryName = tx.categories.name;
        const amount = Number(tx.amount) || 0;

        breakdownMap[categoryName] = (breakdownMap[categoryName] || 0) + amount;
      }
    });

    const breakdown = Object.keys(breakdownMap).map((category) => ({
      category,
      total_amount: breakdownMap[category]
    }));

    res.json({ breakdown });
  } catch (err) {
    console.error('Server error while calculating the breakdown:', err);
    return res.status(500).json({ error: 'Internal server error' });
  }
});


// Start Server at the very end
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});