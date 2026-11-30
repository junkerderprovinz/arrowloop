//go:build !windows

package main

import "errors"

var errNoTask = errors.New("only the Windows installer registers an update task")

// updateTask stands for the Windows installer's task, which no other system has.
type updateTask string

func installerTask() updateTask { return "" }

func (updateTask) start() error                  { return errNoTask }
func (updateTask) read() (taskRun, error)        { return taskRun{}, errNoTask }
func (updateTask) openToSignedIn() (bool, error) { return false, errNoTask }
