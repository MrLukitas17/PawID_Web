import {createClient} from 'npm:@supabase/supabase-js@2.118.0';
import {createHandler} from './handler.js';
const origins=(Deno.env.get('PAWID_APP_URL')||'http://localhost:5500').split(',').map(value=>new URL(value.trim()).origin);
const admin=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}});
Deno.serve(createHandler({admin,origins}));
