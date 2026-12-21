export interface PushOptions {
    body?: string;
    /** Address of the picture. The form with sizes is kept for old code. */
    icon?: string | { x16?: string; x32?: string } | null;
    image?: string;
    badge?: string;
    /** Page to open when the notification is clicked. Only http and https addresses. */
    link?: string;
    /** Close the notification after this many milliseconds. */
    timeout?: number;
    tag?: string;
    lang?: string;
    dir?: 'auto' | 'ltr' | 'rtl';
    data?: any;
    renotify?: boolean;
    requireInteraction?: boolean;
    silent?: boolean;
    timestamp?: number;
    vibrate?: number | number[];
    onShow?: (event?: Event) => void;
    onClick?: (event: Event) => void;
    onClose?: (notification: Notification) => void;
    onError?: (event: Event) => void;
}

export interface PushConfig {
    /** Address of serviceWorker.min.js. Default: '/serviceWorker.min.js' */
    serviceWorker?: string;
    /** Called instead of showing a notification when the browser does not support them. */
    fallback?: (options: PushOptions & { title: string }) => void;
    [key: string]: any;
}

export interface PushNotification {
    get(): Notification | undefined;
    close(): void;
}

export interface PushPermission {
    readonly DEFAULT: 'default';
    readonly GRANTED: 'granted';
    readonly DENIED: 'denied';
    request(): Promise<void>;
    /** @deprecated use the promise */
    request(onGranted?: () => void, onDenied?: () => void): void;
    has(): boolean;
    get(): 'default' | 'granted' | 'denied';
}

export interface PushPlugin {
    plugin: new (config: PushConfig) => object;
    config?: PushConfig | null;
}

export interface PushStatic {
    Permission: PushPermission;
    /** Resolves to null when the fallback was used. */
    create(title: string, options?: PushOptions): Promise<PushNotification | null>;
    count(): number;
    close(tag: string): boolean;
    clear(): boolean;
    supported(): boolean;
    config(settings?: PushConfig): Required<Pick<PushConfig, 'serviceWorker' | 'fallback'>> & PushConfig;
    extend(manifest: PushPlugin): void;
}

declare const Push: PushStatic;
export default Push;
