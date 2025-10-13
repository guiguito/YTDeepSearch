'use client';

import { useApp, AVAILABLE_MODELS, ModelId } from '@/lib/context/AppContext';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ChevronDown, Cpu } from 'lucide-react';
import Link from 'next/link';

interface HeaderProps {
  title?: string;
  showModelSelector?: boolean;
}

export function Header({ title = "YouTube Deep Search", showModelSelector = true }: HeaderProps) {
  const { selectedModel, setSelectedModel } = useApp();
  const currentModel = AVAILABLE_MODELS[selectedModel];

  return (
    <header className="border-b bg-white/50 dark:bg-slate-900/50 backdrop-blur-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-6">
            <Link href="/dashboard" className="flex items-center gap-2">
              <h1 className="text-xl font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                {title}
              </h1>
            </Link>
            
            <nav className="hidden md:flex items-center gap-4">
              <Link href="/dashboard">
                <Button variant="ghost" size="sm">
                  Dashboard
                </Button>
              </Link>
              <Link href="/generate">
                <Button variant="ghost" size="sm">
                  Generate
                </Button>
              </Link>
              <Link href="/chat">
                <Button variant="ghost" size="sm">
                  Chat
                </Button>
              </Link>
            </nav>
          </div>

          {showModelSelector && (
            <div className="flex items-center gap-2">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" className="gap-2">
                    <Cpu className="w-4 h-4" />
                    <span className="hidden sm:inline">{currentModel.icon}</span>
                    <span className="hidden sm:inline">{currentModel.name}</span>
                    <span className="sm:hidden">Model</span>
                    <ChevronDown className="w-4 h-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-64">
                  <DropdownMenuLabel>AI Model</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuRadioGroup 
                    value={selectedModel} 
                    onValueChange={(value) => setSelectedModel(value as ModelId)}
                  >
                    {Object.values(AVAILABLE_MODELS).map((model) => (
                      <DropdownMenuRadioItem 
                        key={model.id} 
                        value={model.id}
                        className="flex flex-col items-start gap-1 p-3"
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-lg">{model.icon}</span>
                          <span className="font-medium">{model.name}</span>
                        </div>
                        <span className="text-xs text-muted-foreground pl-6">
                          {model.description}
                        </span>
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}