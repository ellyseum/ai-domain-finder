#!/usr/bin/env node

const { exec } = require('child_process');
const { promisify } = require('util');
const fs = require('fs');
const path = require('path');

const execAsync = promisify(exec);

// Generate a random gibberish domain name that definitely doesn't exist
function generateGibberishDomain() {
  const chars = 'abcdefghijklmnopqrstuvwxyz';
  const length = 12 + Math.floor(Math.random() * 8); // 12-20 chars
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  // Add random numbers to make it even more unique
  result += Math.floor(Math.random() * 10000);
  return result;
}

// Execute whois command
async function executeWhois(domain, timeout = 15000) {
  try {
    const { stdout, stderr } = await execAsync(`whois ${domain}`, {
      timeout,
      maxBuffer: 1024 * 1024,
    });
    return stdout || stderr || '';
  } catch (error) {
    if (error.stdout) return error.stdout;
    if (error.stderr) return error.stderr;
    throw error;
  }
}

// Extract potential "not found" patterns from WHOIS response
function extractNotFoundPatterns(response, tld) {
  const patterns = [];
  const lines = response.split('\n');
  
  // Common phrases that indicate domain not found
  const notFoundIndicators = [
    /not found/i,
    /no match/i,
    /no data found/i,
    /no entries found/i,
    /available/i,
    /status:\s*free/i,
    /status:\s*available/i,
    /domain not found/i,
    /no object found/i,
    /nothing found/i,
    /not registered/i,
    /no information/i,
    /object does not exist/i,
    /domain.*available/i,
    /is free/i,
    /no such domain/i,
    /query returned 0/i,
    /^%\s*not found/i,
    /status:\s*free/i,
  ];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('%')) {
      // Check comment lines too for "not found" messages
      if (trimmed.startsWith('%') || trimmed.startsWith('#')) {
        for (const indicator of notFoundIndicators) {
          if (indicator.test(trimmed)) {
            patterns.push(trimmed);
            break;
          }
        }
      }
      continue;
    }
    
    for (const indicator of notFoundIndicators) {
      if (indicator.test(trimmed)) {
        patterns.push(trimmed);
        break;
      }
    }
  }

  return patterns;
}

// Process a single TLD
async function processTld(tld, retries = 3) {
  const cleanTld = tld.replace(/^\./, '');
  const gibberish = generateGibberishDomain();
  const testDomain = `${gibberish}.${cleanTld}`;
  
  console.log(`  Testing ${testDomain}...`);
  
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await executeWhois(testDomain);
      
      if (!response || response.length < 10) {
        console.log(`    ⚠️  Empty response for ${cleanTld}, attempt ${attempt}/${retries}`);
        if (attempt < retries) {
          await sleep(2000);
          continue;
        }
        return { tld: cleanTld, patterns: [], rawResponse: '', error: 'Empty response' };
      }
      
      const patterns = extractNotFoundPatterns(response, cleanTld);
      
      return {
        tld: cleanTld,
        patterns,
        rawResponse: response.substring(0, 2000), // Store first 2000 chars for reference
        testDomain,
      };
    } catch (error) {
      console.log(`    ❌ Error for ${cleanTld}: ${error.message}, attempt ${attempt}/${retries}`);
      if (attempt < retries) {
        await sleep(2000);
        continue;
      }
      return { tld: cleanTld, patterns: [], rawResponse: '', error: error.message };
    }
  }
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Load TLDs from CSV
function loadTldsFromCsv(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split('\n').filter(line => line.trim());
  // Skip header if present
  const tlds = lines.filter(line => line.startsWith('.'));
  return tlds;
}

// Load TLDs from GoDaddy JSON
function loadTldsFromGoDaddy(filePath) {
  console.log(`Loading TLDs from: ${filePath}`);
  const content = fs.readFileSync(filePath, 'utf-8');
  console.log(`File size: ${content.length} bytes`);
  const domains = JSON.parse(content);
  // Return full domain objects with name and url
  return domains.map(d => ({ tld: `.${d.name}`, url: d.url }));
}

// Main function
async function main() {
  const args = process.argv.slice(2);
  let startIndex = 0;
  let endIndex = -1;
  
  // Parse arguments
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--start' && args[i + 1]) {
      startIndex = parseInt(args[i + 1], 10);
    }
    if (args[i] === '--end' && args[i + 1]) {
      endIndex = parseInt(args[i + 1], 10);
    }
  }

  const tldFile = path.join(__dirname, '../docs/godaddy-domains.json');
  const outputFile = path.join(__dirname, '../server/src/lib/godaddy-whois-patterns.json');
  
  console.log('🔍 Building WHOIS patterns for GoDaddy TLDs...\n');
  
  // Load TLDs from GoDaddy JSON
  if (!fs.existsSync(tldFile)) {
    console.error(`❌ TLD file not found: ${tldFile}`);
    process.exit(1);
  }
  
  const allTlds = loadTldsFromGoDaddy(tldFile);
  console.log(`📋 Loaded ${allTlds.length} TLDs from GoDaddy JSON\n`);
  
  // Load existing patterns if any
  let existingPatterns = {};
  if (fs.existsSync(outputFile)) {
    try {
      existingPatterns = JSON.parse(fs.readFileSync(outputFile, 'utf-8'));
      console.log(`📂 Loaded ${Object.keys(existingPatterns).length} existing patterns\n`);
    } catch (e) {
      console.log('⚠️  Could not load existing patterns, starting fresh\n');
    }
  }
  
  // Determine which TLDs to process
  const tldsToProcess = endIndex > 0 
    ? allTlds.slice(startIndex, endIndex)
    : allTlds.slice(startIndex);
  
  console.log(`🎯 Processing TLDs ${startIndex} to ${endIndex > 0 ? endIndex : allTlds.length} (${tldsToProcess.length} TLDs)\n`);
  
  const results = { ...existingPatterns };
  let processed = 0;
  let errors = 0;
  
  for (const tldObj of tldsToProcess) {
    const cleanTld = tldObj.tld.replace(/^\./, '');
    const godaddyUrl = tldObj.url;
    
    // Skip if we already have patterns for this TLD
    if (results[cleanTld] && results[cleanTld].patterns && results[cleanTld].patterns.length > 0) {
      console.log(`⏭️  Skipping ${cleanTld} (already have patterns)`);
      continue;
    }
    
    console.log(`\n[${processed + 1}/${tldsToProcess.length}] Processing .${cleanTld}`);
    
    const result = await processTld(tldObj.tld);
    results[cleanTld] = {
      patterns: result.patterns,
      sampleResponse: result.rawResponse,
      testDomain: result.testDomain,
      godaddyUrl: godaddyUrl,
      error: result.error,
      scannedAt: new Date().toISOString(),
    };
    
    if (result.error) {
      errors++;
    }
    
    processed++;
    
    // Save progress every 10 TLDs
    if (processed % 10 === 0) {
      fs.writeFileSync(outputFile, JSON.stringify(results, null, 2));
      console.log(`\n💾 Progress saved (${processed} processed, ${errors} errors)\n`);
    }
    
    // Rate limiting - wait between requests
    await sleep(1500);
  }
  
  // Final save
  fs.writeFileSync(outputFile, JSON.stringify(results, null, 2));
  
  console.log('\n' + '='.repeat(50));
  console.log('✅ WHOIS pattern building complete!');
  console.log(`📊 Total TLDs processed: ${processed}`);
  console.log(`❌ Errors: ${errors}`);
  console.log(`📁 Output saved to: ${outputFile}`);
  
  // Generate summary
  const summary = {
    totalTlds: Object.keys(results).length,
    withPatterns: Object.values(results).filter(r => r.patterns && r.patterns.length > 0).length,
    withErrors: Object.values(results).filter(r => r.error).length,
    generatedAt: new Date().toISOString(),
  };
  
  console.log('\n📈 Summary:');
  console.log(`   TLDs with patterns: ${summary.withPatterns}`);
  console.log(`   TLDs with errors: ${summary.withErrors}`);
}

main().catch(console.error);
