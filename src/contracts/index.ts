/** The only thing modules may import from outside their own folder. */
export * from './world';
export * from './visuals';
export * from './materials';
export * from './sprites';
export * from './blast';
export * from './match';
export * from './buildings';
/** As a namespace, because names like `join` and `start` say too little alone. */
export * as lobbyRules from './lobby';
export * from './online';
export * from './services';
export * from './settings';
export * from './controls';
export * from './module';
