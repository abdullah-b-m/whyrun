#!/usr/bin/env node
import { main } from '../src/cli.js';

const color = process.stdout.isTTY && !process.env.NO_COLOR;
process.exitCode = main(process.argv.slice(2), { color });
