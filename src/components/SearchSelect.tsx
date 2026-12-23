"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { inputCls } from "@/components/ui";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Command, CommandCheck, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";

export type SearchSelectOption = { value: string; label: string };

/** Select com busca (digita e filtra): pra listas grandes (país, estado, cidade). */
export function SearchSelect({
  name,
  required,
  value,
  onChange,
  options,
  placeholder = "Selecione…",
  searchPlaceholder = "Buscar…",
  emptyText = "Nada encontrado.",
  disabled,
  allowCustom,
}: {
  name: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  options: SearchSelectOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  /** Permite usar o texto digitado como valor quando não tem nenhuma opção com esse nome — pra listas incompletas (ex.: cidade). */
  allowCustom?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = options.find((o) => o.value === value);
  const trimmedQuery = query.trim();
  const hasExactMatch = options.some((o) => o.label.localeCompare(trimmedQuery, undefined, { sensitivity: "base" }) === 0);

  return (
    <>
      {/* O valor de verdade pro submit do form; o combobox acima só escolhe. */}
      <input type="hidden" name={name} value={value} required={required} />
      <Popover
        open={open}
        onOpenChange={(v) => {
          setOpen(v);
          if (!v) setQuery("");
        }}
      >
        <PopoverTrigger asChild>
          <button
            type="button"
            disabled={disabled}
            className={cn(
              inputCls,
              "flex items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-60",
              !selected && !value && "text-slate-400",
            )}
          >
            <span className="truncate">{selected ? selected.label : value || placeholder}</span>
            <ChevronDown className="size-4 shrink-0 opacity-50" />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-(--radix-popover-trigger-width) p-0" align="start">
          <Command>
            <CommandInput placeholder={searchPlaceholder} value={query} onValueChange={setQuery} />
            <CommandList>
              {!(allowCustom && trimmedQuery && !hasExactMatch) && <CommandEmpty>{emptyText}</CommandEmpty>}
              {allowCustom && trimmedQuery && !hasExactMatch && (
                <CommandItem
                  value={`__custom__${trimmedQuery}`}
                  onSelect={() => {
                    onChange(trimmedQuery);
                    setOpen(false);
                  }}
                >
                  Usar “{trimmedQuery}”
                </CommandItem>
              )}
              {options.map((o) => (
                <CommandItem
                  key={o.value}
                  value={o.label}
                  onSelect={() => {
                    onChange(o.value);
                    setOpen(false);
                  }}
                >
                  {o.label}
                  {o.value === value && <CommandCheck />}
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
    </>
  );
}
