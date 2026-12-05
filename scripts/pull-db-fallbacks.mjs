import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load env vars manually to avoid missing dependency
const envPath = path.join(__dirname, '../.env.local');
let envContent = '';
try { envContent = fs.readFileSync(envPath, 'utf8'); } catch (e) {}

const getEnv = (key) => {
  const match = envContent.match(new RegExp(`^${key}=(.*)$`, 'm'));
  return match ? match[1].trim() : process.env[key];
};

const url = getEnv('NEXT_PUBLIC_SUPABASE_URL');
const key = getEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY');

if (!url || !key) {
  console.warn('⚠️ Missing Supabase credentials in .env.local. Skipping prebuild data pull.');
  process.exit(0);
}

const supabase = createClient(url, key);

async function pullData() {
  console.log('⏳ Fetching latest data from Supabase for SSG...');

  const [
    { data: projects },
    { data: services },
    { data: skills },
    { data: reviews },
    { data: blogPosts },
    { data: siteSettings }
  ] = await Promise.all([
    supabase.from('projects').select('*').order('universe', { ascending: true }),
    supabase.from('services').select('*').order('order', { ascending: true }),
    supabase.from('skills').select('*').order('order', { ascending: true }),
    supabase.from('reviews').select('*').order('order', { ascending: true }),
    supabase.from('blog_posts').select('*').order('published_date', { ascending: false }),
    supabase.from('site_settings').select('*')
  ]);

  const prebuildData = {
    projects: projects || [],
    services: services || [],
    skills: skills || [],
    reviews: reviews || [],
    blogPosts: blogPosts || [],
    siteSettings: siteSettings || []
  };

  const outputPath = path.join(__dirname, '../src/data/prebuild.json');
  fs.writeFileSync(outputPath, JSON.stringify(prebuildData, null, 2), 'utf-8');
  
  console.log('✅ Successfully pulled DB data and saved to src/data/prebuild.json');
}

pullData().catch((err) => {
  console.error('❌ Failed to pull data from Supabase:', err);
  process.exit(1);
});
