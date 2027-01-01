package planning

import (
	"fmt"
	"time"
)

// Date is a calendar day without time zone, written as "2027-01-31" in JSON.
// The embedded time is always midnight UTC, so daylight saving time cannot
// shift days.
type Date struct{ time.Time }

// MarshalText implements encoding.TextMarshaler.
func (d Date) MarshalText() ([]byte, error) {
	return []byte(d.Format(time.DateOnly)), nil
}

// MarshalJSON replaces the method promoted from time.Time.
func (d Date) MarshalJSON() ([]byte, error) {
	return []byte(`"` + d.Format(time.DateOnly) + `"`), nil
}

// UnmarshalText implements encoding.TextUnmarshaler.
func (d *Date) UnmarshalText(text []byte) error {
	parsed, err := time.Parse(time.DateOnly, string(text))
	if err != nil {
		return fmt.Errorf("parse date: %w", err)
	}
	d.Time = parsed
	return nil
}

// UnmarshalJSON replaces the method promoted from time.Time.
func (d *Date) UnmarshalJSON(data []byte) error {
	if len(data) < 2 || data[0] != '"' || data[len(data)-1] != '"' {
		return fmt.Errorf("parse date: %s is not a string", data)
	}
	return d.UnmarshalText(data[1 : len(data)-1])
}

// ISOWeekday returns 1 for Monday to 7 for Sunday.
func (d Date) ISOWeekday() int32 {
	return int32((d.Weekday()+6)%7) + 1
}

func (d Date) addDays(days int) Date { return Date{d.AddDate(0, 0, days)} }
