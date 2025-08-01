import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

export function loadSneakerOverrides() {
  try {
    const __filename = fileURLToPath(import.meta.url);
    const __dirname = dirname(__filename);
    
    const jsonPath = join(__dirname, '../data/sneakerUrlOverrides.cjs.json');
    
    const jsonData = readFileSync(jsonPath, 'utf8');
    const data = JSON.parse(jsonData);
    
    return data;
  } catch (error) {
    console.error(" Failed to load sneaker overrides:", error);
    return {};
  }
}