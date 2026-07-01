"use client";

import * as React from "react";
import { Loader2, Camera, X } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";

const ACCEPTED_TYPES = [
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
];
const MAX_SIZE_MB = 10;
const INPUT_ID = "food-image-input";

export type FoodImageUploaderProps = {
  onImageSelected: (file: File) => void;
  onClear: () => void;
  isUploading?: boolean;
  previewUrl?: string | null;
  error?: string | null;
};

export function FoodImageUploader({
  onImageSelected,
  onClear,
  isUploading = false,
  previewUrl = null,
  error,
}: FoodImageUploaderProps) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);

  const validationError = error ?? localError;

  function validateFile(file: File): string | null {
    if (!ACCEPTED_TYPES.includes(file.type)) {
      return "Please upload a JPEG, PNG, or WebP image.";
    }
    if (file.size > MAX_SIZE_MB * 1024 * 1024) {
      return `Image must be smaller than ${MAX_SIZE_MB} MB.`;
    }
    return null;
  }

  function handleFile(file: File) {
    setLocalError(null);
    const err = validateFile(file);
    if (err) {
      setLocalError(err);
      return;
    }
    onImageSelected(file);
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    if (inputRef.current) inputRef.current.value = "";
  }

  function handleDrag(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  }

  function handleClear() {
    setLocalError(null);
    onClear();
  }

  const hasPreview = Boolean(previewUrl);

  return (
    <Card className="overflow-hidden border-dashed border-border bg-white shadow-sm">
      <CardContent className="p-0">
        {!hasPreview ? (
          <label
            htmlFor={INPUT_ID}
            onDragEnter={handleDrag}
            onDragLeave={handleDrag}
            onDragOver={handleDrag}
            onDrop={handleDrop}
            className={cn(
              "flex w-full cursor-pointer flex-col items-center justify-center gap-3 p-8 text-center transition-colors",
              "hover:bg-secondary/50 focus-within:ring-2 focus-within:ring-ring focus-within:ring-inset",
              dragActive && "bg-accent/60",
              isUploading && "cursor-not-allowed opacity-60"
            )}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-primary/10 text-primary">
              {isUploading ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <Camera className="h-6 w-6" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">
                {isUploading ? "Analyzing your photo…" : "Tap to upload a photo"}
              </p>
              <p className="text-xs text-muted-foreground">
                JPEG, PNG, or WebP up to {MAX_SIZE_MB} MB
              </p>
            </div>
            <input
              id={INPUT_ID}
              ref={inputRef}
              type="file"
              accept={ACCEPTED_TYPES.join(",")}
              className="sr-only"
              onChange={handleChange}
              disabled={isUploading}
              aria-label="Upload food image"
            />
          </label>
        ) : (
          <div className="relative">
            {/* eslint-disable-next-line @next/next/no-img-element -- object-url preview; next/image cannot safely optimize a blob URL */}
            <img
              src={previewUrl ?? ""}
              alt="Uploaded food preview"
              className="aspect-[4/3] w-full object-cover"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/60 to-transparent p-4">
              <p className="text-left text-sm font-medium text-white">
                {isUploading ? "Analyzing…" : "Ready to analyze"}
              </p>
            </div>
            {!isUploading && (
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="absolute right-2 top-2 h-8 w-8 rounded-full bg-white/90 text-foreground shadow-sm hover:bg-white"
                onClick={handleClear}
                aria-label="Remove image"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
            {isUploading && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/40 backdrop-blur-[1px]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            )}
          </div>
        )}
      </CardContent>
      {validationError && (
        <div className="px-5 pb-5">
          <Alert variant="destructive">
            <AlertDescription>{validationError}</AlertDescription>
          </Alert>
        </div>
      )}
    </Card>
  );
}
