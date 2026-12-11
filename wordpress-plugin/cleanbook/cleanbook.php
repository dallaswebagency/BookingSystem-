<?php
/**
 * Plugin Name:       CleanBook Booking Form
 * Description:       Adds the CleanBook instant-price booking form for cleaning companies. Use the [cleanbook] shortcode or the "CleanBook booking form" block. Works with any theme or page builder.
 * Version:           0.1.0
 * Requires at least: 6.3
 * Requires PHP:      7.4
 * Author:            Dallas Web Agency
 * License:           GPL-2.0-or-later
 * Text Domain:       cleanbook
 */

defined('ABSPATH') || exit;

final class CleanBook_Plugin
{
    const OPTION = 'cleanbook_settings';
    const VERSION = '0.1.0';

    public static function init(): void
    {
        add_action('admin_init', [__CLASS__, 'register_settings']);
        add_action('admin_menu', [__CLASS__, 'add_menu']);
        add_action('init', [__CLASS__, 'register_block']);
        add_shortcode('cleanbook', [__CLASS__, 'render']);
        add_filter('plugin_action_links_' . plugin_basename(__FILE__), [__CLASS__, 'settings_link']);
    }

    /** @return array{company:string,app_url:string,demo:bool} */
    public static function settings(): array
    {
        $s = wp_parse_args((array) get_option(self::OPTION, []), ['company' => '', 'app_url' => '', 'demo' => false]);
        $s['demo'] = (bool) $s['demo'];
        return $s;
    }

    public static function register_settings(): void
    {
        register_setting('cleanbook', self::OPTION, [
            'type' => 'array',
            'sanitize_callback' => static function ($in): array {
                $in = (array) $in;
                return [
                    'company' => sanitize_key($in['company'] ?? ''),
                    'app_url' => esc_url_raw(untrailingslashit(trim((string) ($in['app_url'] ?? ''))), ['https']),
                    'demo' => !empty($in['demo']),
                ];
            },
        ]);
    }

    public static function add_menu(): void
    {
        add_options_page(__('CleanBook', 'cleanbook'), __('CleanBook', 'cleanbook'), 'manage_options', 'cleanbook', [__CLASS__, 'settings_page']);
    }

    public static function settings_link(array $links): array
    {
        array_unshift($links, '<a href="' . esc_url(admin_url('options-general.php?page=cleanbook')) . '">' . esc_html__('Settings', 'cleanbook') . '</a>');
        return $links;
    }

    public static function settings_page(): void
    {
        if (!current_user_can('manage_options')) {
            return;
        }
        $s = self::settings();
        $name = self::OPTION;
        ?>
        <div class="wrap">
            <h1><?php esc_html_e('CleanBook booking form', 'cleanbook'); ?></h1>
            <p><?php esc_html_e('Paste the company key and app address from your CleanBook dashboard, then add the [cleanbook] shortcode or the "CleanBook booking form" block to any page.', 'cleanbook'); ?></p>
            <form method="post" action="options.php">
                <?php settings_fields('cleanbook'); ?>
                <table class="form-table" role="presentation">
                    <tr>
                        <th scope="row"><label for="cb-company"><?php esc_html_e('Company key', 'cleanbook'); ?></label></th>
                        <td><input id="cb-company" class="regular-text" name="<?php echo esc_attr($name); ?>[company]" value="<?php echo esc_attr($s['company']); ?>" placeholder="sparkle-calgary"></td>
                    </tr>
                    <tr>
                        <th scope="row"><label for="cb-app"><?php esc_html_e('App address', 'cleanbook'); ?></label></th>
                        <td><input id="cb-app" class="regular-text" type="url" name="<?php echo esc_attr($name); ?>[app_url]" value="<?php echo esc_attr($s['app_url']); ?>" placeholder="https://app.example.com">
                            <p class="description"><?php esc_html_e('Must start with https://', 'cleanbook'); ?></p></td>
                    </tr>
                    <tr>
                        <th scope="row"><?php esc_html_e('Demo mode', 'cleanbook'); ?></th>
                        <td><label><input type="checkbox" name="<?php echo esc_attr($name); ?>[demo]" value="1" <?php checked($s['demo']); ?>>
                            <?php esc_html_e('Show the sample demo form (no bookings are saved). Use this to preview the design before going live.', 'cleanbook'); ?></label></td>
                    </tr>
                </table>
                <?php submit_button(); ?>
            </form>
            <h2><?php esc_html_e('How to add the form', 'cleanbook'); ?></h2>
            <p><code>[cleanbook]</code> <?php esc_html_e('uses the settings above.', 'cleanbook'); ?> <code>[cleanbook company="other-key"]</code> <?php esc_html_e('shows a different company.', 'cleanbook'); ?></p>
        </div>
        <?php
    }

    public static function register_block(): void
    {
        wp_register_script('cleanbook-block-editor', plugins_url('assets/block-editor.js', __FILE__), ['wp-blocks', 'wp-element', 'wp-block-editor', 'wp-components', 'wp-i18n'], self::VERSION, true);
        register_block_type(__DIR__ . '/block.json', [
            'editor_script' => 'cleanbook-block-editor',
            'render_callback' => static fn (array $attrs): string => self::render(['company' => $attrs['company'] ?? '']),
        ]);
    }

    /** Shortcode and block output. */
    public static function render($atts = []): string
    {
        $s = self::settings();
        $atts = shortcode_atts(['company' => ''], (array) $atts, 'cleanbook');
        $company = sanitize_key($atts['company'] ?: $s['company']);

        if ($s['demo']) {
            wp_enqueue_script('cleanbook-demo', plugins_url('assets/widget-demo.js', __FILE__), [], self::VERSION, ['in_footer' => true, 'strategy' => 'async']);
            return '<div class="cleanbook-embed" data-cleanbook-demo></div>';
        }
        if ($company === '' || $s['app_url'] === '') {
            return current_user_can('manage_options')
                ? '<p><strong>CleanBook:</strong> ' . esc_html__('add your company key and app address in Settings > CleanBook.', 'cleanbook') . '</p>'
                : '';
        }
        wp_enqueue_script('cleanbook-widget', $s['app_url'] . '/widget.js', [], null, ['in_footer' => true, 'strategy' => 'async']);
        return sprintf(
            '<div class="cleanbook" data-cleanbook data-company="%s" data-api="%s"></div><noscript>%s</noscript>',
            esc_attr($company),
            esc_url($s['app_url']),
            sprintf('<a href="%s">%s</a>', esc_url($s['app_url'] . '/book/' . $company), esc_html__('Book online', 'cleanbook'))
        );
    }
}

CleanBook_Plugin::init();
