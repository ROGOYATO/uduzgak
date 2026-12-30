/** @vitest-environment jsdom */
import { fireEvent, render, screen } from '@testing-library/react'
import { expect,it } from 'vitest'
import { App } from './App'

it('exposes a top-level application banner and a separate main content landmark',()=>{
 render(<App />)
 const header=screen.getByRole('banner')
 expect(header.querySelector('h1')?.textContent).toBe('uduzgak')
 expect(screen.getByRole('main').id).toBe('workspace-content')
 expect(header.contains(screen.getByRole('main'))).toBe(false)
})

it('keeps search and view selection in a toolbar separate from filters',()=>{
 render(<App />)
 fireEvent.click(screen.getByRole('button',{name:'Show task filters'}))
 const region=screen.getByRole('region',{name:'Task filters and sorting'})
 expect(region.id).toBe('workspace-filters')
 const toolbar=screen.getByRole('region',{name:'Task toolbar'})
 expect(toolbar.contains(screen.getByLabelText('Search tasks'))).toBe(true)
 expect(toolbar.contains(screen.getByLabelText('Task view'))).toBe(true)
 expect(region.contains(toolbar)).toBe(false)
})

it('labels the Projects and Tasks region separately from Task filters',()=>{
 render(<App />)
 fireEvent.click(screen.getByRole('button',{name:'Show task filters'}))
 const region=screen.getByRole('region',{name:'Lists and tasks'})
 expect(region.id).toBe('workspace-projects')
 expect(region.contains(screen.getByRole('region',{name:'Task filters and sorting'}))).toBe(false)
})
