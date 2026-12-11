<?php

declare(strict_types=1);

namespace CleanBook\Engine\Availability;

/**
 * Server-side twin of widget/src/engine/availability.ts.
 * Arrival windows, each taking `crews` bookings a day. Dates are 'Y-m-d' in the company's zone.
 */
final class SlotFinder
{
    /** @param array<string,mixed> $config */
    public function __construct(private readonly array $config)
    {
    }

    /** @return array{date:string,minutes:int} wall-clock now in the company's time zone */
    public function companyNow(?\DateTimeImmutable $at = null): array
    {
        $tz = new \DateTimeZone($this->config['company']['timezone']);
        $local = ($at ?? new \DateTimeImmutable('now'))->setTimezone($tz);
        return ['date' => $local->format('Y-m-d'), 'minutes' => (int) $local->format('G') * 60 + (int) $local->format('i')];
    }

    private static function dayNumber(string $d): int
    {
        return intdiv((int) (new \DateTimeImmutable($d . ' 00:00:00', new \DateTimeZone('UTC')))->getTimestamp(), 86400);
    }

    private static function weekday(string $d): int
    {
        return (int) (new \DateTimeImmutable($d, new \DateTimeZone('UTC')))->format('w');
    }

    private static function toMin(string $hhmm): int
    {
        [$h, $m] = array_map('intval', explode(':', $hhmm));
        return $h * 60 + $m;
    }

    /**
     * @param array{date:string,minutes:int} $now
     * @param array<string,int> $bookedCounts keys like '2026-12-14|w08'
     * @return array<string,mixed>
     */
    public function daySlots(string $date, array $now, array $bookedCounts = []): array
    {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date) || !checkdate((int) substr($date, 5, 2), (int) substr($date, 8, 2), (int) substr($date, 0, 4))) {
            return ['date' => $date, 'available' => false, 'reason' => 'invalid', 'windows' => []];
        }
        $s = $this->config['schedule'];
        $ahead = self::dayNumber($date) - self::dayNumber($now['date']);
        $base = ['date' => $date, 'windows' => []];
        if ($ahead < 0) {
            return $base + ['available' => false, 'reason' => 'past'];
        }
        if ($ahead > $s['maxDaysAhead']) {
            return $base + ['available' => false, 'reason' => 'too_far'];
        }
        if (in_array($date, $s['blockedDates'], true)) {
            return $base + ['available' => false, 'reason' => 'blocked'];
        }
        if (!in_array(self::weekday($date), $s['workingDays'], true)) {
            return $base + ['available' => false, 'reason' => 'closed'];
        }

        $windows = [];
        foreach ($s['windows'] as $w) {
            $until = $ahead * 1440 + self::toMin($w['start']) - $now['minutes'];
            $left = max(0, $s['crews'] - ($bookedCounts["{$date}|{$w['id']}"] ?? 0));
            $windows[] = $w + ['spotsLeft' => $left, 'available' => $left > 0 && $until >= $s['leadHours'] * 60];
        }
        $any = array_filter($windows, fn ($w) => $w['available']);
        if ($any) {
            return ['date' => $date, 'available' => true, 'windows' => $windows];
        }
        $anySpots = array_filter($windows, fn ($w) => $w['spotsLeft'] > 0);
        return ['date' => $date, 'available' => false, 'reason' => $anySpots ? 'lead_time' : 'full', 'windows' => $windows];
    }

    /** @return list<array<string,mixed>> */
    public function monthSlots(string $yearMonth, array $now, array $bookedCounts = []): array
    {
        [$y, $m] = array_map('intval', explode('-', $yearMonth));
        $days = cal_days_in_month(CAL_GREGORIAN, $m, $y);
        $out = [];
        for ($d = 1; $d <= $days; $d++) {
            $out[] = $this->daySlots(sprintf('%04d-%02d-%02d', $y, $m, $d), $now, $bookedCounts);
        }
        return $out;
    }

    public function isWindowBookable(string $date, string $windowId, array $now, array $bookedCounts = []): bool
    {
        foreach ($this->daySlots($date, $now, $bookedCounts)['windows'] as $w) {
            if ($w['id'] === $windowId) {
                return $w['available'];
            }
        }
        return false;
    }
}
