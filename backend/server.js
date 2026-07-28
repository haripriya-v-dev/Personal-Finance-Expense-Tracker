import express from 'express';
import cors from 'cors';
import { supabase } from './supabase.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Server is running smoothly!' });
});

app.get('/api/categories', async (req, res) => {
  const { data, error } = await supabase.from('categories').select('*');

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  res.json(data);
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});

app.post('/api/auth/register',async(req,res) =>{
  try{
    const {name, email, password}=req.body;

    if(!name || !email ||!password){
      return res.status(400).json({error:'All fields(name,email,password) are required'});
    }

    const hashedPassword= await bcrypt.hash(password,10);

    const{data,error}=await supabase.from('users').insert([{name,email,password_hash: hashedPassword}]).select();

    if(error){
      return res.status(400).json({error:error.message});
    }

    res.status(201).json({
      message:'User registered successfully',
      user:{id: data[0].id,name:data[0].name,email:data[0].email}
    });
  
  }catch (err){
    console.error('Registration error',err);
    res.status(500).json({error:'Server error during registration.'

    });
  }
});

app.post('/api/auth/login',async(req,res)=>{
  try{
    const {email,password}=req.body;
    const {data:user,error}=await supabase.from('users').select('*').eq('email',email).single();
    if(error||!user){
      return res.status(400).json({error: 'Invalid email and password'});
    }
    const isMatch=await bcrypt.compare(password,user.password_hash);
    if(!isMatch){
      return res.status(400).json({error:'Invalid email or password.'});
    }
    const token=jwt.sign({id:user.id,email:user.email},process.env.JWT_SECRET,{expiresIn:'1d'});

    res.json({
      message:'Login successful',
      token,
      user:{
        id:user.id,
        name:user.name,
        email:user.email
      }
    });
  }catch(err){
    console.error('Login error',err);
    res.status(400).json({error:'Server error during login'});
  }
})
const authenticateToken =(req,res,next)=>{
  const authHeader=req.headers['authorization'];
  const token=authHeader && authHeader.split(' ')[1];
  if(!token){
    return res.status(400).json({error:'Access denied.Token missing'});
    jwt.verify(token,process.env.JWT_SECRET,(err,user)=>{
      if(err){
        return res.status(400).json({error:'Invalid or expired token'});
      }
      req.user=user;
      next();
    });
  };
}