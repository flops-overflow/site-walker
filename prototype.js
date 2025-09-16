const puppeteer = require('puppeteer');
const pixelmatch = require('pixelmatch');
const PNG = require('pngjs').PNG;
const fs = require('fs');

async function comparePages() {
	const browser = await puppeteer.launch();

	try {
		// Capture live site
		const livePage = await browser.newPage();
		await livePage.goto('https://barn2.com');
		await livePage.screenshot({ path: 'live-site.png', fullPage: true });

		// Capture local site
		const localPage = await browser.newPage();
		await localPage.goto('http://barn2.test');
		await localPage.screenshot({ path: 'local-site.png', fullPage: true });

		// Compare images
		const liveImg = PNG.sync.read(fs.readFileSync('live-site.png'));
		const localImg = PNG.sync.read(fs.readFileSync('local-site.png'));

		const { width, height } = liveImg;
		const diff = new PNG({ width, height });

		const numDiffPixels = pixelmatch(
			liveImg.data,
			localImg.data,
			diff.data,
			width,
			height,
			{ threshold: 0.1 }
		);

		fs.writeFileSync('diff.png', PNG.sync.write(diff));
		console.log(`Found ${numDiffPixels} different pixels`);

	} finally {
		await browser.close();
	}
}

// Basic usage
const walker = new LocalLinkWalker();
walker.start().then(urls => {
	console.log('Collected URLs:', urls);
});

// With custom options
const customWalker = new LocalLinkWalker({
	maxDepth: 2,              // Only go 2 levels deep
	delay: 500,               // Wait 500ms between requests
	includeFragments: false,  // Ignore URL fragments (#section)
	includeQueryParams: true  // Include query parameters (?param=value)
});

customWalker.start().then(urls => {
	console.log('Collected URLs:', urls);
	console.log('Total URLs found:', urls.length);
});

// Start from a specific URL
const specificWalker = new LocalLinkWalker({ maxDepth: 1 });
specificWalker.walkLinks('/specific-page').then(collected => {
	console.log('URLs from specific page:', Array.from(collected));
});

// Just extract links from current page without walking
const quickWalker = new LocalLinkWalker();
const currentPageLinks = quickWalker.extractLocalLinks();
console.log('Links on current page:', currentPageLinks);

