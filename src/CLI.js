import { URL } from 'url';
import fs from 'fs';
import path from 'path';
import tk from 'terminal-kit';
import readline from "readline";
const { terminal } = tk;

export default class CLI {
	constructor() {
		this.action = 'walk';
		this.results = [];
		this.commits = [];
		CLI.cwd = process.cwd();
		this.options = {
			timeout: 10000,
			maxDepth: 3,
			maxRedirects: 5,
			outputFile: null,
			verbose: false,
			concurrent: false,
			userAgent: 'Really Specific Site Walker/1.0'
		};
		this.sources = [];
	}

	/**
	 * Parse command line arguments
	 */
	parseArgs( args ) {
		args ??= process.argv.slice(2);

		if (args.length === 0 || args.includes('--help') || args.includes('-h')) {
			this.showHelp();
			process.exit(0);
		}

		this.action = args[0];

		let i = 1;
		while (i < args.length) {
			let arg = args[i];
			let parts = arg.split('=',2);
			let value = null;
			if ( parts.length > 1 ) {
				arg = parts[0];
				value = parts[1];
				i++;
			} else {
				value = args[i+1] ?? null;
			}

			i += parts.length;

			switch (arg) {
				case '--timeout':
				case '-t':
					args++;
					this.options.timeout = value;
					break;

				case '--config':
				case '-c':
					this.config = path.join( process.cwd(), value );
					CLI.cwd = path.dirname(this.config);
					break;

				case '--source':
				case '-s':
					this.options.outputFile = value;
					break;

				case '--verbose':
				case '-v':
					this.options.verbose = true;
					break;

				case '--concurrent':
				case '-c':
					this.options.concurrent = true;
					break;

				case '--user-agent':
				case '-u':
					this.options.userAgent = value;
					break;

				case '--max-redirects':
				case '-r':
					this.options.maxRedirects = parseInt(value) || 5;
					break;

				case '--max-depth':
				case '-d':
					this.options.maxDepth = parseInt(value) || 3;
					break;

			}
		}

		if ( this.config ) {
			this.parseConfig( this.config );
		}

		// Validate minimum URL requirement
		if (this.sources.length < 2) {
			console.error('Error: At least 2 URLs are required.');
			this.showHelp();
			process.exit(1);
		}

		if (this.options.verbose) {
			console.log(`Processing ${this.urls.length} URLs:`);
			this.urls.forEach((url, index) => {
				console.log(`  ${index + 1}. ${url}`);
			});
			console.log('');
		}
	}

	parseConfig( config ) {
		try {
			const contents = fs.readFileSync(config, 'utf8');
			const parsed = JSON.parse(contents);

			// Apply configuration options
			if (parsed.timeout) this.options.timeout = parsed.timeout;
			if (parsed.maxRedirects) this.options.maxRedirects = parsed.maxRedirects;
			if (parsed.verbose) this.options.verbose = parsed.verbose;
			if (parsed.concurrent) this.options.concurrent = parsed.concurrent;
			if (parsed.userAgent) this.options.userAgent = parsed.userAgent;
			if (parsed.output) this.options.output = parsed.output;

			// Apply URLs if present
			if (Array.isArray(parsed.sources)) {
				parsed.sources.forEach(source => {
					const sourceConfig = {};
					const url = new URL( source.host );
					if ( url.hash && ! source.gitRef ) {
						sourceConfig.ref = url.hash.replace('#', '');
						url.hash = '';
					}
					if ( source.ref ) {
						sourceConfig.ref = source.ref;
					}
					if ( source.headers ) {
						sourceConfig.headers = source.headers;
					}
					if ( source.localPath ) {
						sourceConfig.localPath = path.join( process.cwd(), path.dirname(config), source.localPath );
					}
					if ( source.delay ) {
						sourceConfig.delay = source.delay;
					}
					if ( source.loadEvent ) {
						sourceConfig.loadEvent = source.loadEvent;
					}
					if ( source.concurrent ) {
						sourceConfig.concurrent = source.concurrent;
					}
					if ( source.queryParams !== null ) {
						sourceConfig.queryParams = source.queryParams;
					}
					if ( source.fragments !== null ) {
						sourceConfig.fragments = source.fragments;
					}
					this.sources.push({
						url: url.toString(),
						...sourceConfig
					});
				})
			}

			if (this.options.verbose) {
				console.log('Loaded configuration from:', config);
			}
		} catch (error) {
			console.error('Error loading config file:', error.message);
			process.exit(1);
		}
	}

	showHelp() {
		console.log('Usage: site-walker <action> [options]');
		console.log('');
		console.log('Actions:');
		console.log('  walk: Walk through all URLs and collect local links');
		console.log('  compare: Compare two URLs');
		console.log('');
		console.log('Options:');
		console.log('  --timeout, -t: Timeout in milliseconds (default: 10000)');
		console.log('  --config, -c: Path to config file');
		console.log('  --source, -s: URL of a source to compare (at least two required)');
	}

	static consoleIO = null;
	static async setup() {
		CLI.consoleIO = terminal.moveTo(1,1);
		terminal.hideCursor();
		terminal.fullscreen(true);
		CLI.clear();

		readline.emitKeypressEvents(process.stdin);
		if ( process.stdin.isTTY ) {
			process.stdin.setRawMode( true );
		}
		process.stdin.on( 'keypress', ( str, key ) => {
			if ( key.name === 'q' || ( key.name === 'c' && key.ctrl ) ) {
				CLI.abort();
			}
		} );
		process.on('SIGINT', () => {
			CLI.abort();
		} );
		process.on('SIGTERM', () => {
			CLI.exit();
		} );
		process.on('SIGQUIT', () => {
			CLI.exit();
		} );
	}

	static abort() {
		CLI.isAborted = true;
		CLI.addContent( { index: 'goodbye', contents: 'Cleaning up to exit...' } );
	}

	static exit() {
		terminal.processExit();
	}

	static clear() {
		CLI.consoleIO.reset();
	}

	static consoleContents = new Map();
	static draw() {
		CLI.clear();
		for( const [ index, output ] of CLI.consoleContents.entries() ) {
			const row = output.row < 0 ? process.stdout.rows - 1 : output.row;
			const col = ( output.col ?? 0 ) < 0 ? process.stdout.columns - output.col : ( output.col ?? 0 );
			const contents = output.contents.split('\n');
			output.scrolling = contents.length + row > process.stdout.rows;
			for( const lineNo in contents ) {
				const line = contents[lineNo];
				CLI.consoleIO.moveTo( col + 1, row + parseInt(lineNo) + 1);
				if ( output.scrolling && lineNo === process.stdout.rows - 1 ) {
					terminal("...");
				} else {
					terminal(line);
				}
			}
		}
	}

	static addContent( newRow ) {
		const index = newRow.index ?? CLI.consoleContents.size;
		if ( typeof newRow === 'string' ) {
			newRow = { contents: newRow };
		}
		CLI.consoleContents.set( index, {
			row: CLI.consoleContents.size,
			...newRow,
		} );
		CLI.draw();
		return index;
	}

	static appendContent( index, contents ) {
		if ( ! CLI.consoleContents.has(index) ) {
			CLI.addContent({contents, index});
		}
		const row = CLI.consoleContents.get(index);
		row.contents += contents;
		CLI.consoleContents.set(index, row);

		CLI.draw();
	}

	static updateContent( index, contents ) {
		if ( typeof contents === 'string' ) {
			contents = { index, contents };
		}
		if ( ! CLI.consoleContents.has(index) ) {
			CLI.addContent( contents );
		}
		const row = CLI.consoleContents.get(index);

		CLI.consoleContents.set(index, {
			...row,
			...contents,
		} );
		CLI.draw();
	}

	static totalLines() {
		return CLI.consoleContents.size;
	}


}
