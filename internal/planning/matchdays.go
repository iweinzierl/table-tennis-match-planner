package planning

import "slices"

// MatchDays returns all days of the half-season on which the team could play:
// those on a selected weekday and outside every blocked period.
func (h HalfSeason) MatchDays() []Date {
	days := []Date{}
	for day := h.StartsOn; !day.After(h.EndsOn.Time); day = day.addDays(1) {
		if slices.Contains(h.Weekdays, day.ISOWeekday()) && !h.isBlocked(day) {
			days = append(days, day)
		}
	}
	return days
}

func (h HalfSeason) isBlocked(day Date) bool {
	return slices.ContainsFunc(h.BlockedPeriods, func(p BlockedPeriod) bool {
		return !day.Before(p.StartsOn.Time) && !day.After(p.EndsOn.Time)
	})
}

func hasNewDays(before, after []Date) bool {
	return slices.ContainsFunc(after, func(day Date) bool { return !slices.Contains(before, day) })
}
