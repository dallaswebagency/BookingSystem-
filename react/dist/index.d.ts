/**
 * <CleanBook company="sparkle-calgary" appUrl="https://app.example.com" />
 *
 * Works in Next.js (App Router and Pages Router), Remix, Vite and Create React App.
 * The widget script loads once per page, after hydration, so it never blocks rendering.
 */
export interface CleanBookProps {
    company: string;
    /** Your CleanBook app address, e.g. https://app.example.com */
    appUrl: string;
    className?: string;
    /** Fires once a booking is confirmed. Good place for a conversion tag. */
    onBookingCompleted?: (detail: {
        reference: string;
        value: number;
        currency: string;
        recurring: boolean;
    }) => void;
    /** Fires on every step change (1 to 5). */
    onStep?: (detail: {
        step: number;
        name: string;
    }) => void;
}
declare global {
    interface Window {
        CleanBook?: {
            mount: (el: HTMLElement, opts: {
                company: string;
                api: string;
            }) => unknown;
        };
    }
}
export declare function CleanBook({ company, appUrl, className, onBookingCompleted, onStep }: CleanBookProps): import("react/jsx-runtime").JSX.Element;
export default CleanBook;
