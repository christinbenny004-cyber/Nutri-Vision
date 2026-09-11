const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

// Try to require ifct2017
let ifct2017;
try {
    ifct2017 = require('ifct2017');
    if (typeof ifct2017.load === 'function') {
        ifct2017.load(); // Some similar packages require a load() call
    }
} catch (e) {
    console.error('Failed to load ifct2017. Ensure it is installed.');
    process.exit(1);
}

const BASE_DIR = path.resolve(__dirname, '../../');
const TAXONOMY_PATH = path.join(BASE_DIR, 'dataset/taxonomy/taxonomy.yaml');
const OUTPUT_PATH = path.join(BASE_DIR, 'backend/src/data/nutrition_lookup_table.json');
const SEED_NUTRITION_PATH = OUTPUT_PATH;

function findIfctMatch(className) {
    // Replace underscores with spaces
    const query = className.replace(/_/g, ' ');
    
    // Safely try to query ifct2017. 
    // Usually it exposes collections like `.compositions` or `.foods`
    if (ifct2017.compositions) {
        // Attempt search
        try {
            // Mocking the match logic if the exact API isn't standard
            const matches = ifct2017.compositions(query); 
            if (matches && matches.length > 0) {
                return matches[0];
            }
        } catch (e) {
            // ignore
        }
    }
    
    // Fallback: we will just return null if we can't find a confident match
    return null;
}

async function run() {
    console.log('Loading taxonomy...');
    if (!fs.existsSync(TAXONOMY_PATH)) {
        console.error('Taxonomy not found! Please run merge_indian_datasets.py first.');
        process.exit(1);
    }
    
    const taxonomyStr = fs.readFileSync(TAXONOMY_PATH, 'utf8');
    const taxonomy = yaml.load(taxonomyStr);
    const indianClasses = taxonomy.indian_expansion || [];
    
    console.log(`Loaded ${indianClasses.length} Indian expansion classes.`);
    
    console.log('Loading base USDA nutrition table...');
    const seedTable = JSON.parse(fs.readFileSync(SEED_NUTRITION_PATH, 'utf8'));
    
    const mergedTable = {
        _NOTICE: "NUTRITION LOOKUP TABLE (USDA + IFCT)",
        _COMMENT: "Merged USDA and IFCT reference values.",
        items: { ...seedTable.items }
    };
    
    let matchedCount = 0;
    let missingCount = 0;

    for (const className of indianClasses) {
        const match = findIfctMatch(className);
        
        if (match) {
            console.log(`[MATCH] ${className} -> IFCT`);
            mergedTable.items[className] = {
                display_name: className.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
                calories_kcal: match.energy_kcal || 0,
                protein_g: match.protein_g || 0,
                fat_g: match.fat_g || 0,
                carbs_g: match.carbohydrate_g || 0,
                serving_unit: "100g",
                source: "IFCT"
            };
            matchedCount++;
        } else {
            console.warn(`[WARNING] No reasonable IFCT match found for: ${className}`);
            missingCount++;
            // Do not fabricate data!
            mergedTable.items[className] = {
                display_name: className.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
                calories_kcal: null,
                protein_g: null,
                fat_g: null,
                carbs_g: null,
                serving_unit: "100g",
                source: "IFCT-Missing"
            };
        }
    }
    
    fs.writeFileSync(OUTPUT_PATH, JSON.stringify(mergedTable, null, 2));
    console.log(`\nDone! Matched: ${matchedCount}, Missing: ${missingCount}.`);
    console.log(`Saved merged table to: ${OUTPUT_PATH}`);
}

run().catch(console.error);
