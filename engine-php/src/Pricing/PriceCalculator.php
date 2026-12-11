<?php

declare(strict_types=1);

namespace CleanBook\Engine\Pricing;

/**
 * Server-side twin of widget/src/engine/pricing.ts.
 * The browser shows an instant price; this class is the one the booking is charged on.
 * Money is integer cents, percentages are basis points, rounding is half-up in integer maths.
 * fixtures/pricing-cases.json is run against both versions so they never drift apart.
 */
final class PriceCalculator
{
    private const POSTAL_RE = '/^([A-Z]\d[A-Z]\d[A-Z]\d|\d{5})$/';

    /** @param array<string,mixed> $config company config (same JSON as the widget gets) */
    public function __construct(private readonly array $config)
    {
    }

    public static function normalizePostal(string $raw): string
    {
        return (string) preg_replace('/[^A-Z0-9]/', '', strtoupper($raw));
    }

    private static function cents(float|int $dollars): int
    {
        return (int) round($dollars * 100);
    }

    private static function pct(int $cents, int $bps): int
    {
        return ($cents <= 0 || $bps <= 0) ? 0 : intdiv($cents * $bps + 5000, 10000);
    }

    /** @return array<string,mixed> */
    public function findArea(string $rawPostal): array
    {
        $postal = self::normalizePostal($rawPostal);
        if (!preg_match(self::POSTAL_RE, $postal)) {
            throw new QuoteError('invalid_postal');
        }
        $best = null;
        foreach ($this->config['serviceAreas'] as $area) {
            $p = self::normalizePostal($area['prefix']);
            if (str_starts_with($postal, $p) && ($best === null || strlen($p) > strlen(self::normalizePostal($best['prefix'])))) {
                $best = $area;
            }
        }
        if ($best === null) {
            throw new QuoteError('area_not_served');
        }
        return $best;
    }

    /** @return array{subtotalCents:int,discountCents:int,minimumAdjustCents:int,taxCents:int,totalCents:int} */
    private static function visit(int $subtotal, int $discountBps, int $minimumCents, int $taxBps): array
    {
        $discount = self::pct($subtotal, $discountBps);
        $after = $subtotal - $discount;
        $minAdj = max(0, $minimumCents - $after);
        $taxable = $after + $minAdj;
        $tax = self::pct($taxable, $taxBps);
        return [
            'subtotalCents' => $subtotal,
            'discountCents' => $discount,
            'minimumAdjustCents' => $minAdj,
            'taxCents' => $tax,
            'totalCents' => $taxable + $tax,
        ];
    }

    private static function find(array $list, mixed $id): ?array
    {
        foreach ($list as $item) {
            if (($item['id'] ?? null) === $id) {
                return $item;
            }
        }
        return null;
    }

    /**
     * @param array<string,mixed> $sel postalCode, serviceId, bedrooms, bathrooms, sqftBandId, homeTypeId, frequencyId, extras[{id,qty}], modifiers[]
     * @return array<string,mixed>
     */
    public function quote(array $sel): array
    {
        $c = $this->config;
        $area = $this->findArea((string) ($sel['postalCode'] ?? ''));

        $service = self::find($c['services'], $sel['serviceId'] ?? null) ?? throw new QuoteError('invalid_service');
        $freq = self::find($c['frequencies'], $sel['frequencyId'] ?? null);
        if ($freq === null || !in_array($freq['id'], $service['frequencies'], true)) {
            throw new QuoteError('invalid_frequency');
        }

        $br = $c['home']['bedrooms'];
        $bedrooms = $sel['bedrooms'] ?? null;
        if (!is_int($bedrooms) || $bedrooms < $br['min'] || $bedrooms > $br['max']) {
            throw new QuoteError('invalid_bedrooms');
        }
        $ba = $c['home']['bathrooms'];
        $bathrooms = $sel['bathrooms'] ?? null;
        if (!is_int($bathrooms) && !is_float($bathrooms)) {
            throw new QuoteError('invalid_bathrooms');
        }
        $steps = ($bathrooms - $ba['min']) / $ba['step'];
        if ($bathrooms < $ba['min'] || $bathrooms > $ba['max'] || abs($steps - round($steps)) > 1e-9) {
            throw new QuoteError('invalid_bathrooms');
        }

        $band = self::find($c['home']['sqftBands'], $sel['sqftBandId'] ?? null);
        $type = self::find($c['home']['homeTypes'], $sel['homeTypeId'] ?? null);
        if ($band === null || $type === null) {
            throw new QuoteError('invalid_home');
        }

        $extras = [];
        foreach ($sel['extras'] ?? [] as $e) {
            $def = self::find($c['extras'], $e['id'] ?? null);
            $qty = $e['qty'] ?? null;
            $max = $def['maxQty'] ?? 1;
            if ($def === null || isset($extras[$def['id']]) || !is_int($qty) || $qty < 1 || $qty > $max) {
                throw new QuoteError('invalid_extra');
            }
            $extras[$def['id']] = ['def' => $def, 'qty' => $qty];
        }
        $mods = [];
        foreach (array_unique($sel['modifiers'] ?? []) as $id) {
            $mods[] = self::find($c['modifiers'], $id) ?? throw new QuoteError('invalid_modifier');
        }

        $serviceCents = self::cents($service['base']) + $bedrooms * self::cents($service['perBedroom'])
            + (int) round($bathrooms * self::cents($service['perBathroom']))
            + self::cents($band['add']) + self::cents($type['add']);
        $extrasCents = 0;
        $repeatCents = 0;
        $extraMinutes = 0;
        foreach ($extras as $e) {
            $line = self::cents($e['def']['price']) * $e['qty'];
            $extrasCents += $line;
            if (!empty($e['def']['repeat'])) {
                $repeatCents += $line;
            }
            $extraMinutes += ($e['def']['minutes'] ?? 0) * $e['qty'];
        }
        $modCents = array_sum(array_map(fn ($m) => self::cents($m['amount']), $mods));
        $modMinutes = array_sum(array_map(fn ($m) => $m['minutes'] ?? 0, $mods));
        $minimum = self::cents($service['minimum']);
        $taxBps = (int) $area['taxRateBps'];

        $first = self::visit($serviceCents + $extrasCents + $modCents, (int) $freq['discountBps'], $minimum, $taxBps);
        $recurring = $freq['id'] === 'once' ? null
            : self::visit($serviceCents + $repeatCents + $modCents, (int) $freq['discountBps'], $minimum, $taxBps);

        $m = $service['minutes'];
        $minutes = $m['base'] + $bedrooms * $m['perBedroom'] + (int) round($bathrooms * $m['perBathroom']) + $extraMinutes + $modMinutes;

        $bedLabel = $bedrooms === 0 ? ($br['zeroLabel'] ?? '0 bedrooms') : "{$bedrooms} bed";
        $lines = [['label' => "{$service['name']}, {$bedLabel}, {$bathrooms} bath", 'cents' => $serviceCents, 'kind' => 'service']];
        foreach ($extras as $e) {
            $lines[] = ['label' => $e['qty'] > 1 ? "{$e['def']['label']} x {$e['qty']}" : $e['def']['label'], 'cents' => self::cents($e['def']['price']) * $e['qty'], 'kind' => 'extra'];
        }
        foreach ($mods as $mod) {
            $lines[] = ['label' => $mod['label'], 'cents' => self::cents($mod['amount']), 'kind' => 'modifier'];
        }
        if ($first['discountCents']) {
            $lines[] = ['label' => sprintf('%s discount (%s%%)', $freq['label'], $freq['discountBps'] / 100), 'cents' => -$first['discountCents'], 'kind' => 'discount'];
        }
        if ($first['minimumAdjustCents']) {
            $lines[] = ['label' => 'Minimum visit charge', 'cents' => $first['minimumAdjustCents'], 'kind' => 'minimum'];
        }
        if ($first['taxCents']) {
            $lines[] = ['label' => $area['taxLabel'] ?? 'Tax', 'cents' => $first['taxCents'], 'kind' => 'tax'];
        }

        return $first + [
            'currency' => $c['company']['currency'],
            'areaLabel' => $area['label'],
            'serviceCents' => $serviceCents,
            'extrasCents' => $extrasCents,
            'modifiersCents' => $modCents,
            'discountBps' => (int) $freq['discountBps'],
            'taxBps' => $taxBps,
            'taxLabel' => $area['taxLabel'] ?? 'Tax',
            'recurring' => $recurring,
            'minutes' => $minutes,
            'lines' => $lines,
        ];
    }
}
