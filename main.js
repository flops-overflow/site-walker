#!/usr/bin/env node
import { chromium, devices } from "playwright";
import CLI from "./src/CLI.js";
import Walker from "./src/Walker.js";

const config = new CLI();
config.parseArgs();

const browser = await chromium.launch( { headless: true } );
const context = await browser.newContext(devices[ config.device ?? 'Desktop Chrome' ] ?? devices['Desktop Chrome']);

const collect = config.options?.output ?? {};

const walker = new Walker( {
	baseUrl:     config.sources[0].url,
	maxDepth:    config.sources[0].depth ?? null,
	delay:       config.sources[0].delay ?? null,
	concurrent:  config.sources[0].concurrent ?? null,
	queryParams: config.sources[0].queryParams ?? true,
	fragments:   config.sources[0].fragments ?? false,
	verbose:     config.verbose ?? false,
	browser:     context,
	collect:     collect,
} );
await walker.start();
if ( walker.errors ) {
	console.log('\n\nErrors:');
	for ( const url in walker.errors ) {
		console.log(`  ${url}: ${walker.errors[url].length} errors`);
		walker.errors[url].forEach(error => {
			console.log(`    ${error.message}`);
		});
	}
}

console.log('Done.');
CLI.exit();
