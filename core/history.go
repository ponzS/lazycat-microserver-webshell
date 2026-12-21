package core

import (
	"bytes"

	"lcmd-webshell/internal/pkg/fonts"
)

type paneHistory struct {
	chunks      [][]byte
	bytes       int
	base        uint64
	end         uint64
	kittyPrefix int // Progress through ESC _ G at the retained history boundary.
}

type paneHistorySnapshot struct {
	checkpoint         *terminalMemoryCheckpoint
	checkpointFallback bool
	chunks             [][]byte
	generation         string
	syncMode           string
	serverBase         uint64
	serverEnd          uint64
	deltaFrom          uint64
	deltaTo            uint64
	resizeEpoch        uint64
	cols               int
	rows               int
	pixelWidth         int
	pixelHeight        int
}

func historyLimitBytesForTerminalScrollback(scrollback int) int {
	if err := fonts.ValidateTerminalScrollback(scrollback); err != nil {
		scrollback = fonts.DefaultTerminalScrollback
	}
	return scrollback * averageHistoryBytesPerLine
}

func makeHistoryChunks(data []byte) [][]byte {
	if len(data) == 0 {
		return nil
	}
	chunks := make([][]byte, 0, (len(data)+historyChunkMaxBytes-1)/historyChunkMaxBytes)
	for len(data) > 0 {
		chunkSize := min(len(data), historyChunkMaxBytes)
		chunk := append([]byte(nil), data[:chunkSize]...)
		chunks = append(chunks, chunk)
		data = data[chunkSize:]
	}
	return chunks
}

func (h *paneHistory) append(chunk []byte) {
	if len(chunk) == 0 {
		return
	}
	h.chunks = append(h.chunks, chunk)
	h.bytes += len(chunk)
	h.end += uint64(len(chunk))
}

func (h *paneHistory) trim(limit int) {
	if limit <= 0 || h.bytes <= limit {
		return
	}

	dropBytes := h.bytes - limit
	for dropBytes > 0 && len(h.chunks) > 0 {
		chunk := h.chunks[0]
		h.trackKittyBoundary(chunk[:min(dropBytes, len(chunk))])
		if dropBytes >= len(chunk) {
			dropBytes -= len(chunk)
			h.bytes -= len(chunk)
			h.base += uint64(len(chunk))
			h.chunks[0] = nil
			h.chunks = h.chunks[1:]
			continue
		}

		// A byte limit is a hard bound. Do not retain a whole chunk when only
		// part of its prefix needs to be discarded.
		h.chunks[0] = append([]byte(nil), chunk[dropBytes:]...)
		h.bytes -= dropBytes
		h.base += uint64(dropBytes)
		dropBytes = 0
	}
	if h.bytes < 0 {
		h.bytes = 0
	}
}

const kittyStart = "\x1b_G"

// Only the last escape in the discarded prefix can straddle the cut. Keep
// its state across PTY reads, never the discarded image bytes.
func (h *paneHistory) trackKittyBoundary(discarded []byte) {
	if i := bytes.LastIndexByte(discarded, '\x1b'); i >= 0 {
		h.kittyPrefix = 1
		discarded = discarded[i+1:]
	}
	for h.kittyPrefix > 0 && h.kittyPrefix < len(kittyStart) && len(discarded) > 0 {
		if discarded[0] != kittyStart[h.kittyPrefix] {
			h.kittyPrefix = 0
			return
		}
		h.kittyPrefix++
		discarded = discarded[1:]
	}
	if h.kittyPrefix == len(kittyStart) && bytes.IndexAny(discarded, "\x18\x1a") >= 0 {
		h.kittyPrefix = 0
	}
}

// A fresh raw replay has no parser state for a truncated Kitty command.
// Resume at its terminator (or cancellation) instead of printing base64.
// Delta subscribers already have their parser state and need every byte.
func (h *paneHistory) rawReplayStart() uint64 {
	if h.kittyPrefix == 0 {
		return h.base
	}
	prefix := kittyStart[h.kittyPrefix:]
	cursor := h.base
	for _, chunk := range h.chunks {
		n := min(len(prefix), len(chunk))
		if string(chunk[:n]) != prefix[:n] {
			return h.base
		}
		prefix = prefix[n:]
		if i := bytes.IndexAny(chunk, "\x1b\x18\x1a"); i >= 0 {
			return cursor + uint64(i)
		}
		cursor += uint64(len(chunk))
	}
	return cursor
}

func (h *paneHistory) snapshot() paneHistorySnapshot {
	if start := h.rawReplayStart(); start != h.base {
		snapshot := h.snapshotFrom(start)
		snapshot.serverBase = start
		return snapshot
	}
	return paneHistorySnapshot{
		chunks:     append([][]byte(nil), h.chunks...),
		serverBase: h.base,
		serverEnd:  h.end,
		deltaFrom:  h.base,
		deltaTo:    h.end,
	}
}

func (h *paneHistory) snapshotFrom(cursor uint64) paneHistorySnapshot {
	if cursor < h.base {
		cursor = h.base
	}
	if cursor > h.end {
		cursor = h.end
	}
	snapshot := paneHistorySnapshot{
		serverBase: h.base,
		serverEnd:  h.end,
		deltaFrom:  cursor,
		deltaTo:    h.end,
	}
	if cursor >= h.end {
		return snapshot
	}
	skip := cursor - h.base
	for _, chunk := range h.chunks {
		chunkBytes := uint64(len(chunk))
		if skip >= chunkBytes {
			skip -= chunkBytes
			continue
		}
		if skip > 0 {
			chunk = chunk[skip:]
			skip = 0
		}
		snapshot.chunks = append(snapshot.chunks, chunk)
	}
	return snapshot
}

func (s paneHistorySnapshot) bytes() []byte {
	var total int
	for _, chunk := range s.chunks {
		total += len(chunk)
	}
	if total == 0 {
		return nil
	}
	data := make([]byte, 0, total)
	for _, chunk := range s.chunks {
		data = append(data, chunk...)
	}
	return data
}
