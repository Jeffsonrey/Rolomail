// What Angular's test builder does before the specs run, for the Vitest config that Stryker uses.
import '@angular/compiler';
import '@angular/localize/init';
import { getTestBed } from '@angular/core/testing';
import { BrowserTestingModule, platformBrowserTesting } from '@angular/platform-browser/testing';

getTestBed().initTestEnvironment(BrowserTestingModule, platformBrowserTesting());
