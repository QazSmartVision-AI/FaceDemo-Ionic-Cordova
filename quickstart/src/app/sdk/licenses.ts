// Development licenses, valid through December 31, 2027. A license covers one SDK edition and the
// app's application id (Android) or bundle identifier (iOS). Replace with your own license.
const ANDROID: Record<string, string> = {
  'ai.qazsmartvision.quickstart':
    'QSVL1.bGljZW5zZWU9cWF6IGZhY2UgZGVtbwpwcm9kdWN0PWZhY2UKcGxhdGZvcm09YW5kcm9pZAphcHA9YWkucWF6c21hcnR2aXNpb24uZmFjZWRlbW8KYXBwPWFpLnFhenNtYXJ0dmlzaW9uLnF1aWNrc3RhcnQKZXhwaXJlcz0yMDI3LTEyLTMxCg==.OZ6LmrVyx4z9+OiZjgjdbcfIcHsaroZ1k/wwqdbl9vBgCQhqcV6f+xN4yWuGJGXGzOqcPHPSREQur0pFiRQrCA==',
  'ai.qazsmartvision.quickstart.pro':
    'QSVL1.bGljZW5zZWU9UWF6U21hcnRWaXNpb24gRmFjZSBTREsgUHJvIFF1aWNrc3RhcnQgKGRldmVsb3BtZW50KQpwcm9kdWN0PWZhY2UtcHJvCnBsYXRmb3JtPWFuZHJvaWQKYXBwPWFpLnFhenNtYXJ0dmlzaW9uLnF1aWNrc3RhcnQucHJvCmV4cGlyZXM9MjAyNy0xMi0zMQo=.jz5lJ0OA4HKuoCnRlnzhboSSJeIU3jQ/UOM4+OAr8IN8LYejlyAaT8XFMOSEBhopSg0NDqdzRA3ADRHcMxTMAQ==',
};
const IOS: Record<string, string> = {
  'ai.qazsmartvision.quickstart':
    'QSVL1.bGljZW5zZWU9aW9zIGFwcApwcm9kdWN0PWZhY2UKcGxhdGZvcm09aW9zCmFwcD1haS5xYXpzbWFydHZpc2lvbi5xdWlja3N0YXJ0CmFwcD1haS5xYXpzbWFydHZpc2lvbi5xdWlja3N0YXJ0LioKZXhwaXJlcz0yMDI3LTEyLTMxCg==.dSNWLDeEQwMJi4ZSmfIaJ0Vzayqe++TK6k7HdaxNMxyCt8bPg6srqYJgWSfOC4LClaGBIU1yFjiqY5ec7bj7Cg==',
  'ai.qazsmartvision.quickstart.pro':
    'QSVL1.bGljZW5zZWU9aW9zIGFwcApwcm9kdWN0PWZhY2UtcHJvCnBsYXRmb3JtPWlvcwphcHA9YWkucWF6c21hcnR2aXNpb24ucXVpY2tzdGFydC5wcm8KYXBwPWFpLnFhenNtYXJ0dmlzaW9uLnF1aWNrc3RhcnQucHJvLioKZXhwaXJlcz0yMDI3LTEyLTMxCg==.QB1oQ0wOuAIO60CRx6hYqdYstJ3KxxuS1HrJjPrHfBgwRdB7FEaxQ2M9f6Yl8EzmMUnzG3OeueEixumXLfp3AA==',
};

/** The license for appId on the given platform: its own entry, or the longest entry it extends. */
export function licenseFor(appId: string, ios: boolean): string {
  const table = ios ? IOS : ANDROID;
  if (table[appId]) return table[appId];
  let best: string | undefined;
  for (const key of Object.keys(table)) {
    if (appId.startsWith(key + '.') && (!best || key.length > best.length)) best = key;
  }
  return best ? table[best] : '';
}
