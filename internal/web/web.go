// Package web embeds the built frontend into the server binary.
package web

import (
	"embed"
	"io/fs"
)

// The frontend build writes to dist. The directory holds only .gitkeep until
// then, so the Go code compiles without Node.js.
//
//go:embed all:dist
var dist embed.FS

// Files returns the built frontend.
func Files() fs.FS {
	files, err := fs.Sub(dist, "dist")
	if err != nil {
		panic(err) // Only possible if the embed directive above is wrong.
	}
	return files
}
