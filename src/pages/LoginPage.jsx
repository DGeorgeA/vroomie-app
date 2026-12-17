import React from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { ensureSubscriberRecord } from '../services/authService';
import VroomieLogin from './VroomieLogin';
export default function LoginPage() {
 const navigate = useNavigate();
 return <VroomieLogin auth={supabase.auth} navigate={navigate} onAuthenticated={ensureSubscriberRecord} />;
}
