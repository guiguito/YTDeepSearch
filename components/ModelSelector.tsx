'use client';

import { AVAILABLE_MODELS, ModelId } from '@/lib/context/AppContext';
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

interface ModelSelectorProps {
  selectedModel: ModelId;
  onModelChange: (model: ModelId) => void;
  label?: string;
}

export function ModelSelector({ selectedModel, onModelChange, label = "AI Model" }: ModelSelectorProps) {
  const currentModel = AVAILABLE_MODELS[selectedModel];

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Cpu className="w-4 h-4" strokeWidth={1.5} />
          <span className="hidden sm:inline">{currentModel.icon}</span>
          <span className="hidden sm:inline">{currentModel.name}</span>
          <span className="sm:hidden">Model</span>
          <ChevronDown className="w-4 h-4" strokeWidth={1.5} />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup 
          value={selectedModel} 
          onValueChange={(value) => onModelChange(value as ModelId)}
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
  );
}
