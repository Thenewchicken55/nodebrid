export const envGet = (name: string): string | undefined => process.env[name];

export const envGetRequired = (name: string): string => {
  const value = envGet(name);
  if (!value) {
    throw new Error(`Environment variable "${name}" is not configured.`);
  }

  return value;
};

export const envGetAppId = (): string => process.env['MANIFEST_ID'] || 'org.nodebrid.addon';

export const envGetAppName = (): string => process.env['MANIFEST_NAME'] || 'NoDebrid';

export const envIsProd = (): boolean => process.env['NODE_ENV'] === 'production';

export const envIsTest = (): boolean => process.env['NODE_ENV'] === 'test';
