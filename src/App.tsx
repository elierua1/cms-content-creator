/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { 
  FolderOpen, 
  FileImage, 
  Download, 
  CheckCircle2, 
  AlertCircle, 
  RefreshCw,
  Settings,
  Info,
  FileCode,
  Globe,
  FileJson,
  ArrowRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import JSZip from 'jszip';
import { saveAs } from 'file-saver';

interface FileItem {
  file: File;
  status: 'pending' | 'processing' | 'completed' | 'error';
  id: string;
}

const MIME_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

type AppTab = 'creator' | 'mapper';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('creator');
  
  // Package Creator State
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // HTML Mapper State
  const [cmsDomain, setCmsDomain] = useState('https://vo1754053176660.lightning.force.com');
  const [mappingFile, setMappingFile] = useState<File | null>(null);
  const [htmlFile, setHtmlFile] = useState<File | null>(null);
  const [isMapping, setIsMapping] = useState(false);

  const handleFolderSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = event.target.files;
    if (!selectedFiles) return;

    const filteredFiles = Array.from(selectedFiles)
      .filter((file: File) => {
        const ext = '.' + file.name.split('.').pop()?.toLowerCase();
        return ext in MIME_TYPES;
      })
      .map((file: File) => ({
        file,
        status: 'pending' as const,
        id: Math.random().toString(36).substring(7)
      }));

    setFiles(filteredFiles);
    setProgress(0);
  };

  const processFiles = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setProgress(0);

    const zip = new JSZip();

    try {
      for (let i = 0; i < files.length; i++) {
        const item = files[i];
        const { file } = item;
        
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'processing' } : f));

        const lastDotIndex = file.name.lastIndexOf('.');
        const name = file.name.substring(0, lastDotIndex);
        const ext = file.name.substring(lastDotIndex).toLowerCase();
        const mimeType = MIME_TYPES[ext];
        
        const folderName = name.replace(/ /g, "_");
        const itemFolder = zip.folder(folderName);
        
        if (itemFolder) {
          const isImage = ['.png', '.jpg', '.jpeg', '.gif'].includes(ext);
          const cmsType = isImage ? "sfdc_cms__image" : "sfdc_cms__document";

          const contentJson = {
            "type": cmsType,
            "title": name,
            "contentBody": {
              "sfdc_cms:media": {
                "source": {
                  "type": "file",
                  "mimeType": mimeType
                }
              }
            }
          };
          
          itemFolder.file('content.json', JSON.stringify(contentJson, null, 2));

          const mediaFolder = itemFolder.folder("_media");
          if (mediaFolder) {
            mediaFolder.file(file.name, file);
          }
        }

        if (files.length < 10) await new Promise(r => setTimeout(r, 50));

        setProgress(Math.round(((i + 1) / files.length) * 100));
        setFiles(prev => prev.map((f, idx) => idx === i ? { ...f, status: 'completed' } : f));
      }

      const content = await zip.generateAsync({ type: "blob" });
      saveAs(content, "cms_import_package.zip");
    } catch (error) {
      console.error("Processing failed:", error);
      alert("An error occurred during processing.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleMapHtml = async () => {
    if (!mappingFile || !htmlFile || !cmsDomain) {
      alert("Please provide the mapping JSON, HTML file, and CMS domain.");
      return;
    }

    setIsMapping(true);

    try {
      const mappingText = await mappingFile.text();
      const mappingData = JSON.parse(mappingText);
      const mappingList = mappingData.details || [];

      let htmlContent = await htmlFile.text();
      const domain = cmsDomain.replace(/\/$/, ''); // Remove trailing slash

      mappingList.forEach((item: any) => {
        const title = item.title;
        const key = item.contentKey;

        if (title && key) {
          const newUrl = `${domain}/cms/media/${key}`;
          
          // Regex for src and background attributes
          // Matches: src="path/to/title.ext" or src='path/to/title.ext'
          const extensions = Object.keys(MIME_TYPES).map(ext => ext.replace('.', '')).join('|');
          
          // Replace src
          const srcPattern = new RegExp(`(src=["'])([^"']*?)${title}\\.(${extensions})(["'])`, 'gi');
          htmlContent = htmlContent.replace(srcPattern, `$1${newUrl}$4`);

          // Replace background
          const bgPattern = new RegExp(`(background=["'])([^"']*?)${title}\\.(${extensions})(["'])`, 'gi');
          htmlContent = htmlContent.replace(bgPattern, `$1${newUrl}$4`);
        }
      });

      const blob = new Blob([htmlContent], { type: 'text/html' });
      saveAs(blob, 'FINAL_MARKETING_EMAIL.html');
    } catch (error) {
      console.error("Mapping failed:", error);
      alert("An error occurred during mapping. Please check your files.");
    } finally {
      setIsMapping(false);
    }
  };

  const reset = () => {
    if (activeTab === 'creator') {
      setFiles([]);
      setProgress(0);
      setIsProcessing(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    } else {
      setMappingFile(null);
      setHtmlFile(null);
      setIsMapping(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f5f5] text-[#1a1a1a] font-sans p-4 md:p-8">
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <header className="mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-4xl font-light tracking-tight mb-2">CMS Toolset</h1>
            <p className="text-muted-foreground text-sm flex items-center gap-2">
              <Info size={14} />
              Salesforce CMS asset management and HTML mapping.
            </p>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={reset}
              className="px-4 py-2 rounded-xl bg-white border border-black/5 shadow-sm hover:bg-gray-50 transition-colors text-sm flex items-center gap-2"
            >
              <RefreshCw size={16} className={(isProcessing || isMapping) ? "animate-spin" : ""} />
              Reset
            </button>
          </div>
        </header>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-gray-200/50 rounded-2xl mb-8 w-fit">
          <button
            onClick={() => setActiveTab('creator')}
            className={`px-6 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === 'creator' ? 'bg-white shadow-sm text-black' : 'text-muted-foreground hover:text-black'}`}
          >
            Package Creator
          </button>
          <button
            onClick={() => setActiveTab('mapper')}
            className={`px-6 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === 'mapper' ? 'bg-white shadow-sm text-black' : 'text-muted-foreground hover:text-black'}`}
          >
            HTML Asset Mapper
          </button>
        </div>

        <AnimatePresence mode="wait">
          {activeTab === 'creator' ? (
            <motion.div 
              key="creator"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-8"
            >
              {/* Left Column: Controls */}
              <div className="lg:col-span-1 space-y-6">
                <section className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4 flex items-center gap-2">
                    <Settings size={14} />
                    Actions
                  </h2>
                  
                  <div className="space-y-4">
                    <div className="bg-gray-50 p-4 rounded-xl border border-black/5">
                      <h3 className="text-sm font-medium mb-2">Package Info</h3>
                      <ul className="text-[11px] space-y-1 text-muted-foreground">
                        <li>• Structure: [name]/_media/[file]</li>
                        <li>• Metadata: content.json</li>
                        <li>• CMS Types: Image / Document</li>
                      </ul>
                    </div>

                    <div className="pt-2">
                      <input
                        type="file"
                        ref={fileInputRef}
                        onChange={handleFolderSelect}
                        // @ts-ignore
                        webkitdirectory=""
                        directory=""
                        multiple
                        className="hidden"
                      />
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={isProcessing}
                        className="w-full py-4 rounded-xl bg-black text-white font-medium flex items-center justify-center gap-3 hover:bg-black/90 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <FolderOpen size={20} />
                        Select Folder
                      </button>
                    </div>

                    {files.length > 0 && (
                      <button
                        onClick={processFiles}
                        disabled={isProcessing}
                        className="w-full py-4 rounded-xl bg-emerald-600 text-white font-medium flex items-center justify-center gap-3 hover:bg-emerald-700 transition-all disabled:opacity-50"
                      >
                        {isProcessing ? (
                          <>
                            <RefreshCw size={20} className="animate-spin" />
                            Processing...
                          </>
                        ) : (
                          <>
                            <Download size={20} />
                            Generate CMS Package
                          </>
                        )}
                      </button>
                    )}
                  </div>
                </section>

                {isProcessing && (
                  <section className="bg-white p-6 rounded-2xl shadow-sm border border-black/5">
                    <div className="flex justify-between items-center mb-2">
                      <span className="text-xs font-medium">Overall Progress</span>
                      <span className="text-xs font-bold">{progress}%</span>
                    </div>
                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                      <motion.div 
                        className="h-full bg-emerald-500"
                        initial={{ width: 0 }}
                        animate={{ width: `${progress}%` }}
                      />
                    </div>
                  </section>
                )}
              </div>

              {/* Right Column: File List */}
              <div className="lg:col-span-2">
                <section className="bg-white rounded-2xl shadow-sm border border-black/5 overflow-hidden flex flex-col h-full min-h-[500px]">
                  <div className="p-6 border-bottom border-black/5 flex justify-between items-center">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                      <FileImage size={14} />
                      Queue ({files.length} images)
                    </h2>
                  </div>

                  <div className="flex-1 overflow-y-auto max-h-[600px] p-2">
                    {files.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-muted-foreground p-12 text-center">
                        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mb-4">
                          <FolderOpen size={32} className="opacity-20" />
                        </div>
                        <p className="text-sm">No folder selected.</p>
                        <p className="text-xs mt-1">Select a folder containing images to begin.</p>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <AnimatePresence initial={false}>
                          {files.map((item) => (
                            <motion.div
                              key={item.id}
                              initial={{ opacity: 0, y: 10 }}
                              animate={{ opacity: 1, y: 0 }}
                              className="flex items-center justify-between p-3 rounded-xl hover:bg-gray-50 transition-colors group"
                            >
                              <div className="flex items-center gap-3 overflow-hidden">
                                <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                                  <FileImage size={20} className="text-gray-400" />
                                </div>
                                <div className="overflow-hidden">
                                  <p className="text-sm font-medium truncate">{item.file.name}</p>
                                  <p className="text-[10px] text-muted-foreground">
                                    {(item.file.size / 1024).toFixed(1)} KB • {item.file.type}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-3">
                                {item.status === 'pending' && (
                                  <span className="text-[10px] font-medium px-2 py-1 rounded-full bg-gray-100 text-gray-500">
                                    Pending
                                  </span>
                                )}
                                {item.status === 'processing' && (
                                  <RefreshCw size={16} className="text-blue-500 animate-spin" />
                                )}
                                {item.status === 'completed' && (
                                  <CheckCircle2 size={18} className="text-emerald-500" />
                                )}
                                {item.status === 'error' && (
                                  <AlertCircle size={18} className="text-red-500" />
                                )}
                              </div>
                            </motion.div>
                          ))}
                        </AnimatePresence>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="mapper"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="grid grid-cols-1 md:grid-cols-2 gap-8"
            >
              <section className="bg-white p-8 rounded-2xl shadow-sm border border-black/5 space-y-6">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                  <Globe size={14} />
                  Configuration
                </h2>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">CMS Public Domain</label>
                    <div className="relative">
                      <Globe className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                      <input 
                        type="text"
                        value={cmsDomain}
                        onChange={(e) => setCmsDomain(e.target.value)}
                        placeholder="https://your-domain.lightning.force.com"
                        className="w-full pl-10 pr-4 py-3 rounded-xl bg-gray-50 border border-black/5 text-sm focus:ring-2 focus:ring-black/5 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">Success JSON Mapping</label>
                      <label className={`flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-2xl cursor-pointer transition-colors ${mappingFile ? 'border-emerald-200 bg-emerald-50/30' : 'border-gray-200 hover:border-gray-300 bg-gray-50'}`}>
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <FileJson className={`mb-2 ${mappingFile ? 'text-emerald-500' : 'text-gray-400'}`} size={24} />
                          <p className="text-xs text-gray-500 font-medium">
                            {mappingFile ? mappingFile.name : 'Upload JSON'}
                          </p>
                        </div>
                        <input type="file" className="hidden" accept=".json" onChange={(e) => setMappingFile(e.target.files?.[0] || null)} />
                      </label>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-2">HTML File to Fix</label>
                      <label className={`flex flex-col items-center justify-center w-full h-32 border-2 border-dashed rounded-2xl cursor-pointer transition-colors ${htmlFile ? 'border-emerald-200 bg-emerald-50/30' : 'border-gray-200 hover:border-gray-300 bg-gray-50'}`}>
                        <div className="flex flex-col items-center justify-center pt-5 pb-6">
                          <FileCode className={`mb-2 ${htmlFile ? 'text-emerald-500' : 'text-gray-400'}`} size={24} />
                          <p className="text-xs text-gray-500 font-medium">
                            {htmlFile ? htmlFile.name : 'Upload HTML'}
                          </p>
                        </div>
                        <input type="file" className="hidden" accept=".html,.htm" onChange={(e) => setHtmlFile(e.target.files?.[0] || null)} />
                      </label>
                    </div>
                  </div>

                  <button
                    onClick={handleMapHtml}
                    disabled={isMapping || !mappingFile || !htmlFile}
                    className="w-full py-4 rounded-xl bg-black text-white font-medium flex items-center justify-center gap-3 hover:bg-black/90 transition-all disabled:opacity-50"
                  >
                    {isMapping ? (
                      <>
                        <RefreshCw size={20} className="animate-spin" />
                        Mapping Assets...
                      </>
                    ) : (
                      <>
                        <ArrowRight size={20} />
                        Fix HTML Assets
                      </>
                    )}
                  </button>
                </div>
              </section>

              <div className="space-y-6">
                <section className="bg-white p-8 rounded-2xl shadow-sm border border-black/5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-4 flex items-center gap-2">
                    <Info size={14} />
                    How it works
                  </h2>
                  <div className="space-y-4 text-sm text-gray-600">
                    <p>This tool automates the process of updating local image references in your HTML files with their new Salesforce CMS public URLs.</p>
                    <ol className="space-y-3 list-decimal list-inside">
                      <li>Upload the <span className="font-semibold">Success JSON</span> file received after importing your assets to Salesforce.</li>
                      <li>Upload your <span className="font-semibold">HTML email</span> or page template.</li>
                      <li>The tool will find all <code className="bg-gray-100 px-1 rounded">src</code> and <code className="bg-gray-100 px-1 rounded">background</code> attributes matching your asset titles.</li>
                      <li>It replaces them with: <code className="bg-gray-100 px-1 rounded text-xs break-all">{cmsDomain}/cms/media/[contentKey]</code></li>
                    </ol>
                  </div>
                </section>

                {isMapping && (
                  <motion.div 
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="bg-emerald-50 border border-emerald-100 p-6 rounded-2xl flex items-center gap-4"
                  >
                    <div className="w-10 h-10 rounded-full bg-emerald-500 flex items-center justify-center text-white">
                      <CheckCircle2 size={24} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-emerald-900">Processing Complete</p>
                      <p className="text-xs text-emerald-700">Your fixed HTML file has been downloaded.</p>
                    </div>
                  </motion.div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
