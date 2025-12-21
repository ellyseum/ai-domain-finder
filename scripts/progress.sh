#!/usr/bin/env bash
#
# Progress bar and spinner utilities for Makefile tasks
#

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
DIM='\033[2m'
NC='\033[0m'

# Spinner characters (ASCII compatible)
SPINNER_CHARS=('|' '/' '-' '\')

# Progress bar settings
PROGRESS_BAR_WIDTH=30

# Hide cursor
hide_cursor() {
    printf '\033[?25l'
}

# Show cursor
show_cursor() {
    printf '\033[?25h'
}

# Clear line and move cursor to beginning
clear_line() {
    printf '\r\033[K'
}

# Draw progress bar
# Usage: draw_progress_bar current total
draw_progress_bar() {
    local current=$1
    local total=$2
    local percent=$((current * 100 / total))
    local filled=$((current * PROGRESS_BAR_WIDTH / total))
    local empty=$((PROGRESS_BAR_WIDTH - filled))
    
    printf "["
    if [[ $filled -gt 0 ]]; then
        printf "${GREEN}"
        for ((i=0; i<filled; i++)); do printf "#"; done
        printf "${NC}"
    fi
    if [[ $empty -gt 0 ]]; then
        printf "${DIM}"
        for ((i=0; i<empty; i++)); do printf "-"; done
        printf "${NC}"
    fi
    printf "]"
    printf " ${CYAN}%3d%%${NC}" "$percent"
}

# Multi-step progress that rewrites the same line
# Usage: multi_step_run "Overall message" "step1:cmd1" "step2:cmd2" ...
# Each step is "message:command"
multi_step_run() {
    local overall_message="$1"
    shift
    local steps=("$@")
    local total=${#steps[@]}
    local current=0
    
    hide_cursor
    trap 'show_cursor; printf "\n"; exit' INT TERM
    
    for step in "${steps[@]}"; do
        local message="${step%%:*}"
        local command="${step#*:}"
        current=$((current + 1))
        
        local spin_idx=0
        
        # Run command in background
        local tmp_file=$(mktemp)
        (eval "$command" > "$tmp_file" 2>&1; echo $? > "${tmp_file}.exit") &
        local cmd_pid=$!
        
        # Animate spinner while command runs
        while kill -0 $cmd_pid 2>/dev/null; do
            clear_line
            printf "${YELLOW}${SPINNER_CHARS[$spin_idx]}${NC} "
            draw_progress_bar $current $total
            printf " %s" "$message"
            spin_idx=$(( (spin_idx + 1) % ${#SPINNER_CHARS[@]} ))
            sleep 0.08
        done
        
        wait $cmd_pid 2>/dev/null
        local exit_code=$(cat "${tmp_file}.exit" 2>/dev/null || echo 1)
        local output=$(cat "$tmp_file" 2>/dev/null)
        rm -f "$tmp_file" "${tmp_file}.exit"
        
        if [[ $exit_code -ne 0 ]]; then
            clear_line
            printf "${RED}✖${NC} "
            draw_progress_bar $current $total
            printf " %s\n" "$message"
            if [[ -n "$output" ]]; then
                printf "${DIM}%s${NC}\n" "$(echo "$output" | head -3)"
            fi
            show_cursor
            trap - INT TERM
            return $exit_code
        fi
    done
    
    # Final success state
    clear_line
    printf "${GREEN}✔${NC} "
    draw_progress_bar $total $total
    printf " %s\n" "$overall_message"
    
    show_cursor
    trap - INT TERM
    return 0
}

# Simple spinner for single operations (no progress bar)
# Usage: spin "message" command args...
spin() {
    local message="$1"
    shift
    
    hide_cursor
    trap 'show_cursor; printf "\n"; exit' INT TERM
    
    local spin_idx=0
    
    # Show initial state
    printf "${YELLOW}${SPINNER_CHARS[$spin_idx]}${NC} %s" "$message"
    
    # Run command in background
    local tmp_file=$(mktemp)
    ("$@" > "$tmp_file" 2>&1; echo $? > "${tmp_file}.exit") &
    local cmd_pid=$!
    
    # Animate spinner
    while kill -0 $cmd_pid 2>/dev/null; do
        spin_idx=$(( (spin_idx + 1) % ${#SPINNER_CHARS[@]} ))
        clear_line
        printf "${YELLOW}${SPINNER_CHARS[$spin_idx]}${NC} %s" "$message"
        sleep 0.08
    done
    
    wait $cmd_pid 2>/dev/null
    local exit_code=$(cat "${tmp_file}.exit" 2>/dev/null || echo 1)
    local output=$(cat "$tmp_file" 2>/dev/null)
    rm -f "$tmp_file" "${tmp_file}.exit"
    
    clear_line
    if [[ $exit_code -eq 0 ]]; then
        printf "${GREEN}✔${NC} %s\n" "$message"
    else
        printf "${RED}✖${NC} %s\n" "$message"
        if [[ -n "$output" ]]; then
            printf "${DIM}%s${NC}\n" "$(echo "$output" | head -3)"
        fi
    fi
    
    show_cursor
    trap - INT TERM
    
    return $exit_code
}
